package com.tickeasy.ticketing.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.outbox.JdbcOutboxRepository;
import com.tickeasy.common.outbox.JdbcOutboxWriter;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.ticketing.config.QrCredentialProperties;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.grpc.CheckinAccessPort;
import com.tickeasy.ticketing.grpc.CheckinEventCatalogPort;
import com.tickeasy.ticketing.model.dto.AccountCheckinAccess;
import com.tickeasy.ticketing.model.dto.CheckinEventSessionsInfo;
import com.tickeasy.ticketing.model.dto.CheckinEventSummaryInfo;
import com.tickeasy.ticketing.model.dto.CheckinPermission;
import com.tickeasy.ticketing.model.dto.CheckinResult;
import com.tickeasy.ticketing.model.dto.CheckinScanBatchItemRequest;
import com.tickeasy.ticketing.model.dto.CheckinScanBatchRequest;
import com.tickeasy.ticketing.model.dto.CheckinScanBatchResponse;
import com.tickeasy.ticketing.model.dto.LocalizedText;
import com.tickeasy.ticketing.model.dto.SessionSchedule;
import com.tickeasy.ticketing.model.dto.SyncedScanResult;
import com.tickeasy.ticketing.model.entity.CheckinScan;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.repository.CheckinScanRepository;
import com.tickeasy.ticketing.repository.TicketRepository;
import com.tickeasy.ticketing.service.CheckinCounterPort;
import com.tickeasy.ticketing.service.CheckinService;
import com.tickeasy.ticketing.service.DynamicQrVerifier;
import com.tickeasy.ticketing.service.impl.CheckinPersistenceService;
import com.tickeasy.ticketing.service.impl.CheckinServiceImpl;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.jdbc.AutoConfigureTestDatabase;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

@DataJpaTest
@ActiveProfiles("test")
@Testcontainers
@AutoConfigureTestDatabase(replace = AutoConfigureTestDatabase.Replace.NONE)
@Transactional(propagation = Propagation.NOT_SUPPORTED)
@Import({
  CheckinPersistenceService.class,
  DynamicQrVerifier.class,
  CheckinServiceImpl.class,
  CheckinBatchSyncIT.BatchSyncTestConfig.class
})
class CheckinBatchSyncIT {

  private static final UUID STAFF_ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  private static final UUID ORG_ID = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  private static final UUID EVENT_ID = UUID.fromString("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
  private static final UUID SESSION_ID = UUID.fromString("dddddddd-dddd-4ddd-8ddd-dddddddddddd");
  private static final UUID ORDER_ID = UUID.fromString("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee");
  private static final String QR_SECRET = "ticket-qr-secret-key";

  private static final Instant OPENS_AT = Instant.parse("2026-12-20T08:00:00Z");
  private static final Instant STARTS_AT = Instant.parse("2026-12-20T10:00:00Z");
  private static final Instant ENDS_AT = Instant.parse("2026-12-20T13:00:00Z");
  private static final Instant CLOSES_AT = Instant.parse("2026-12-20T12:00:00Z");
  private static final Instant SERVER_NOW = Instant.parse("2026-12-20T09:30:00Z");

  @Container @ServiceConnection
  static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:17");

  @Autowired private TicketRepository ticketRepository;
  @Autowired private CheckinScanRepository checkinScanRepository;
  @Autowired private CheckinService checkinService;
  @Autowired private DynamicQrVerifier dynamicQrVerifier;
  @Autowired private ConfigurableAccessPort accessPort;
  @Autowired private RecordingCounterPort counterPort;
  @Autowired private JdbcTemplate jdbcTemplate;

  @BeforeEach
  void setUp() {
    jdbcTemplate.execute("TRUNCATE TABLE checkin_scans, tickets, outbox_events");
    accessPort.setAllowed(true);
    counterPort.reset();
  }

  @Test
  void replayingSameBatchRecordsOnceAndInvalidItemsDoNotAbortBatch() {
    UUID validTicketId = UUID.randomUUID();
    UUID voidedTicketId = UUID.randomUUID();
    ticketRepository.saveAndFlush(buildTicket(validTicketId, Ticket.Status.VALID, null));
    ticketRepository.saveAndFlush(buildTicket(voidedTicketId, Ticket.Status.VOIDED, null));

    Instant t1 = Instant.parse("2026-12-20T09:05:00Z");
    Instant t2 = Instant.parse("2026-12-20T09:06:00Z");
    Instant t3 = Instant.parse("2026-12-20T09:07:00Z");

    UUID validScanId = UUID.randomUUID();
    UUID voidedScanId = UUID.randomUUID();
    UUID malformedScanId = UUID.randomUUID();

    CheckinScanBatchRequest request =
        new CheckinScanBatchRequest(
            "batch-replay-1",
            EVENT_ID.toString(),
            SESSION_ID.toString(),
            List.of(
                new CheckinScanBatchItemRequest(
                    validScanId.toString(),
                    CheckinScan.Method.QR_SCAN,
                    qrPayload(validTicketId, t1),
                    null,
                    t1),
                new CheckinScanBatchItemRequest(
                    voidedScanId.toString(),
                    CheckinScan.Method.QR_SCAN,
                    qrPayload(voidedTicketId, t2),
                    null,
                    t2),
                new CheckinScanBatchItemRequest(
                    malformedScanId.toString(),
                    CheckinScan.Method.QR_SCAN,
                    "not-a-valid-qr",
                    null,
                    t3)));

    UserContext staff = new UserContext(STAFF_ID, List.of("CHECKIN_STAFF"));
    CheckinScanBatchResponse first = checkinService.syncOfflineBatch(staff, request);

    assertThat(first.syncBatchId()).isEqualTo("batch-replay-1");
    assertThat(first.accessRevoked()).isFalse();
    assertThat(first.results()).hasSize(3);
    assertThat(first.results())
        .extracting(SyncedScanResult::result)
        .containsExactly(CheckinResult.ACCEPTED, CheckinResult.INVALID, CheckinResult.INVALID);

    Ticket validTicket = ticketRepository.findById(validTicketId).orElseThrow();
    assertThat(validTicket.getStatus()).isEqualTo(Ticket.Status.CHECKED_IN);
    assertThat(validTicket.getCheckedInAt()).isEqualTo(t1);

    assertThat(checkinScanRepository.findAll()).hasSize(2);
    List<String> outboxTypes =
        jdbcTemplate.queryForList(
            "select event_type from outbox_events order by created_at asc", String.class);
    assertThat(outboxTypes).containsExactly("TICKET_CHECKED_IN");
    assertThat(counterPort.incrementsFor(SESSION_ID)).isEqualTo(1);

    CheckinScanBatchResponse replay = checkinService.syncOfflineBatch(staff, request);

    assertThat(replay.accessRevoked()).isFalse();
    assertThat(replay.results()).hasSize(3);
    assertThat(replay.results())
        .extracting(SyncedScanResult::result)
        .containsExactly(CheckinResult.ACCEPTED, CheckinResult.INVALID, CheckinResult.INVALID);
    assertThat(checkinScanRepository.findAll()).hasSize(2);
    assertThat(jdbcTemplate.queryForObject("select count(*) from outbox_events", Integer.class))
        .isEqualTo(1);
    assertThat(counterPort.incrementsFor(SESSION_ID)).isEqualTo(1);
  }

  @Test
  void revokedStaffStillSyncsOfflineBatchAndReceivesAccessRevokedTrue() {
    accessPort.setAllowed(false);

    UUID ticketId = UUID.randomUUID();
    ticketRepository.saveAndFlush(buildTicket(ticketId, Ticket.Status.VALID, null));

    Instant scannedAt = Instant.parse("2026-12-20T09:05:00Z");
    UUID scanId = UUID.randomUUID();
    CheckinScanBatchRequest request =
        new CheckinScanBatchRequest(
            "batch-revoked-1",
            EVENT_ID.toString(),
            SESSION_ID.toString(),
            List.of(
                new CheckinScanBatchItemRequest(
                    scanId.toString(),
                    CheckinScan.Method.QR_SCAN,
                    qrPayload(ticketId, scannedAt),
                    null,
                    scannedAt)));

    UserContext revokedStaff = new UserContext(STAFF_ID, List.of("CHECKIN_STAFF"));
    CheckinScanBatchResponse response = checkinService.syncOfflineBatch(revokedStaff, request);

    assertThat(response.accessRevoked()).isTrue();
    assertThat(response.results()).hasSize(1);
    assertThat(response.results().get(0).result()).isEqualTo(CheckinResult.ACCEPTED);
    assertThat(ticketRepository.findById(ticketId).orElseThrow().getStatus())
        .isEqualTo(Ticket.Status.CHECKED_IN);
    assertThat(jdbcTemplate.queryForObject("select count(*) from outbox_events", Integer.class))
        .isEqualTo(1);
    assertThat(counterPort.incrementsFor(SESSION_ID)).isEqualTo(1);
  }

  @Test
  void firstScanWinsDemotesLaterOnlineScanWithoutReincrementingCounterOrOutbox() {
    UUID ticketId = UUID.randomUUID();
    UUID existingScanId = UUID.randomUUID();
    Instant t1 = Instant.parse("2026-12-20T09:05:00Z");
    Instant t2 = Instant.parse("2026-12-20T09:10:00Z");
    Instant t3 = Instant.parse("2026-12-20T09:15:00Z");

    ticketRepository.saveAndFlush(buildTicket(ticketId, Ticket.Status.CHECKED_IN, t2));
    checkinScanRepository.saveAndFlush(
        CheckinScan.builder()
            .id(existingScanId)
            .ticketId(ticketId)
            .staffAccountId(STAFF_ID)
            .method(CheckinScan.Method.QR_SCAN)
            .scannedAt(t2)
            .result(CheckinResult.ACCEPTED.name())
            .build());

    UUID earlierScanId = UUID.randomUUID();
    UUID laterScanId = UUID.randomUUID();
    CheckinScanBatchRequest request =
        new CheckinScanBatchRequest(
            "batch-fsw-1",
            EVENT_ID.toString(),
            SESSION_ID.toString(),
            List.of(
                new CheckinScanBatchItemRequest(
                    laterScanId.toString(),
                    CheckinScan.Method.QR_SCAN,
                    qrPayload(ticketId, t3),
                    null,
                    t3),
                new CheckinScanBatchItemRequest(
                    earlierScanId.toString(),
                    CheckinScan.Method.QR_SCAN,
                    qrPayload(ticketId, t1),
                    null,
                    t1)));

    UserContext staff = new UserContext(STAFF_ID, List.of("CHECKIN_STAFF"));
    CheckinScanBatchResponse response = checkinService.syncOfflineBatch(staff, request);

    assertThat(response.accessRevoked()).isFalse();
    assertThat(response.results()).hasSize(2);
    assertThat(response.results().get(0).scanId()).isEqualTo(earlierScanId.toString());
    assertThat(response.results().get(0).result()).isEqualTo(CheckinResult.ACCEPTED);
    assertThat(response.results().get(0).checkedInAt()).isEqualTo(t1);
    assertThat(response.results().get(1).scanId()).isEqualTo(laterScanId.toString());
    assertThat(response.results().get(1).result()).isEqualTo(CheckinResult.ALREADY_CHECKED_IN);
    assertThat(response.results().get(1).checkedInAt()).isEqualTo(t1);

    CheckinScan demotedExisting = checkinScanRepository.findById(existingScanId).orElseThrow();
    assertThat(demotedExisting.getResult()).isEqualTo(CheckinResult.ALREADY_CHECKED_IN.name());
    assertThat(ticketRepository.findById(ticketId).orElseThrow().getCheckedInAt()).isEqualTo(t1);
    assertThat(jdbcTemplate.queryForObject("select count(*) from outbox_events", Integer.class))
        .isZero();
    assertThat(counterPort.incrementsFor(SESSION_ID)).isZero();
  }

  private Ticket buildTicket(UUID ticketId, Ticket.Status status, Instant checkedInAt) {
    return Ticket.builder()
        .id(ticketId)
        .orderId(ORDER_ID)
        .orderItemId(UUID.randomUUID())
        .eventId(EVENT_ID)
        .sessionId(SESSION_ID)
        .ticketClassName("VIP")
        .seatLabel("A1")
        .customerName("Nguyen Van An")
        .customerPhone("0901234567")
        .qrSecretHash(QR_SECRET)
        .status(status)
        .issuedAt(OPENS_AT.minusSeconds(3600))
        .checkedInAt(checkedInAt)
        .build();
  }

  private String qrPayload(UUID ticketId, Instant at) {
    long step = dynamicQrVerifier.stepAt(at);
    return ticketId + "." + step + "." + dynamicQrVerifier.sign(QR_SECRET, ticketId, step);
  }

  @TestConfiguration
  static class BatchSyncTestConfig {

    @Bean
    QrCredentialProperties qrCredentialProperties() {
      QrCredentialProperties properties = new QrCredentialProperties();
      properties.setStepSeconds(30);
      return properties;
    }

    @Bean
    Clock clock() {
      return Clock.fixed(SERVER_NOW, ZoneOffset.UTC);
    }

    @Bean
    OutboxWriter outboxWriter(JdbcTemplate jdbcTemplate, Clock clock) {
      ObjectMapper objectMapper = JsonMapper.builder().addModule(new JavaTimeModule()).build();
      return new JdbcOutboxWriter(
          new JdbcOutboxRepository(jdbcTemplate, "outbox_events"),
          objectMapper,
          "ticketing-service",
          clock);
    }

    @Bean
    ConfigurableAccessPort checkinAccessPort() {
      return new ConfigurableAccessPort();
    }

    @Bean
    CheckinEventCatalogPort checkinEventCatalogPort() {
      return new StubCatalogPort();
    }

    @Bean
    RecordingCounterPort checkinCounterPort() {
      return new RecordingCounterPort();
    }
  }

  static final class ConfigurableAccessPort implements CheckinAccessPort {

    private final AtomicBoolean allowed = new AtomicBoolean(true);

    void setAllowed(boolean value) {
      allowed.set(value);
    }

    @Override
    public List<AccountCheckinAccess> listAccountCheckinAccess(UUID accountId) {
      return List.of(new AccountCheckinAccess(ORG_ID, "CHECKIN_STAFF", false, List.of(EVENT_ID)));
    }

    @Override
    public CheckinPermission checkEventCheckinPermission(
        UUID accountId, UUID eventId, UUID organizationId) {
      return allowed.get()
          ? new CheckinPermission(true, "CHECKIN_STAFF")
          : new CheckinPermission(false, "");
    }
  }

  private static final class StubCatalogPort implements CheckinEventCatalogPort {

    private final SessionSchedule schedule =
        new SessionSchedule(
            SESSION_ID,
            EVENT_ID,
            STARTS_AT,
            ENDS_AT,
            OPENS_AT,
            CLOSES_AT,
            "SCHEDULED",
            new LocalizedText("Su kien", "Event"),
            "event",
            "PUBLISHED",
            null,
            null,
            null,
            null,
            ORG_ID);

    @Override
    public SessionSchedule getSession(UUID sessionId) {
      if (!SESSION_ID.equals(sessionId)) {
        throw new TicketException(ErrorCode.TICKET_SESSION_NOT_FOUND);
      }
      return schedule;
    }

    @Override
    public List<CheckinEventSummaryInfo> listCheckinEvents(
        Collection<UUID> organizationIds, Collection<UUID> eventIds) {
      return List.of();
    }

    @Override
    public Optional<CheckinEventSessionsInfo> findSessionsByEvent(UUID eventId) {
      return Optional.empty();
    }
  }

  static final class RecordingCounterPort implements CheckinCounterPort {

    private final ConcurrentHashMap<UUID, AtomicInteger> counts = new ConcurrentHashMap<>();

    @Override
    public void increment(UUID sessionId) {
      counts.computeIfAbsent(sessionId, ignored -> new AtomicInteger()).incrementAndGet();
    }

    @Override
    public OptionalLong getCount(UUID sessionId) {
      AtomicInteger value = counts.get(sessionId);
      return value == null ? OptionalLong.empty() : OptionalLong.of(value.get());
    }

    int incrementsFor(UUID sessionId) {
      AtomicInteger value = counts.get(sessionId);
      return value == null ? 0 : value.get();
    }

    void reset() {
      counts.clear();
    }
  }
}
