package com.tickeasy.ticketing.integration;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.tickeasy.common.context.UserContext;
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
import com.tickeasy.ticketing.model.dto.CheckinScanRequest;
import com.tickeasy.ticketing.model.dto.CheckinScanResponse;
import com.tickeasy.ticketing.model.dto.LocalizedText;
import com.tickeasy.ticketing.model.dto.SessionSchedule;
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
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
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
  CheckinConcurrencyIT.ConcurrencyTestConfig.class
})
class CheckinConcurrencyIT {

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
  @Autowired private RecordingCounterPort counterPort;
  @Autowired private JdbcTemplate jdbcTemplate;

  @BeforeEach
  void setUp() {
    jdbcTemplate.execute("TRUNCATE TABLE checkin_scans, tickets, outbox_events");
    counterPort.reset();
  }

  @Test
  void twoDevicesScanningSameTicketConcurrentlyProduceOneAcceptedAndReplayByScanIdIsIdempotent()
      throws Exception {
    UUID ticketId = UUID.randomUUID();
    ticketRepository.saveAndFlush(buildValidTicket(ticketId));

    UserContext staffA = new UserContext(STAFF_ID, List.of("CHECKIN_STAFF"));
    UserContext staffB = new UserContext(UUID.randomUUID(), List.of("CHECKIN_STAFF"));
    UUID scanIdA = UUID.randomUUID();
    UUID scanIdB = UUID.randomUUID();
    String payload = qrPayload(ticketId, SERVER_NOW);

    CheckinScanRequest requestA =
        new CheckinScanRequest(
            scanIdA.toString(),
            EVENT_ID.toString(),
            SESSION_ID.toString(),
            CheckinScan.Method.QR_SCAN,
            payload,
            null,
            SERVER_NOW);
    CheckinScanRequest requestB =
        new CheckinScanRequest(
            scanIdB.toString(),
            EVENT_ID.toString(),
            SESSION_ID.toString(),
            CheckinScan.Method.QR_SCAN,
            payload,
            null,
            SERVER_NOW.plusMillis(50));

    CountDownLatch ready = new CountDownLatch(2);
    CountDownLatch start = new CountDownLatch(1);
    ExecutorService executor = Executors.newFixedThreadPool(2);
    try {
      Callable<CheckinScanResponse> taskA =
          () -> {
            ready.countDown();
            start.await(5, TimeUnit.SECONDS);
            return checkinService.scanOnline(staffA, requestA);
          };
      Callable<CheckinScanResponse> taskB =
          () -> {
            ready.countDown();
            start.await(5, TimeUnit.SECONDS);
            return checkinService.scanOnline(staffB, requestB);
          };

      Future<CheckinScanResponse> futureA = executor.submit(taskA);
      Future<CheckinScanResponse> futureB = executor.submit(taskB);
      assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
      start.countDown();

      CheckinScanResponse responseA = futureA.get(15, TimeUnit.SECONDS);
      CheckinScanResponse responseB = futureB.get(15, TimeUnit.SECONDS);

      List<CheckinScanResponse> responses = List.of(responseA, responseB);
      List<CheckinScanResponse> accepted =
          responses.stream().filter(r -> r.result() == CheckinResult.ACCEPTED).toList();
      List<CheckinScanResponse> alreadyCheckedIn =
          responses.stream().filter(r -> r.result() == CheckinResult.ALREADY_CHECKED_IN).toList();

      assertThat(accepted).hasSize(1);
      assertThat(alreadyCheckedIn).hasSize(1);
      assertThat(alreadyCheckedIn.get(0).firstCheckedInAt()).isNotNull();

      Ticket persistedTicket = ticketRepository.findById(ticketId).orElseThrow();
      assertThat(persistedTicket.getStatus()).isEqualTo(Ticket.Status.CHECKED_IN);
      assertThat(persistedTicket.getCheckedInAt()).isNotNull();

      List<CheckinScan> scans = checkinScanRepository.findByTicketId(ticketId);
      assertThat(scans).hasSize(2);
      assertThat(scans)
          .extracting(CheckinScan::getResult)
          .containsExactlyInAnyOrder(
              CheckinResult.ACCEPTED.name(), CheckinResult.ALREADY_CHECKED_IN.name());

      List<String> outboxTypes =
          jdbcTemplate.queryForList(
              "select event_type from outbox_events order by created_at asc", String.class);
      assertThat(outboxTypes).containsExactly("TICKET_CHECKED_IN");
      assertThat(counterPort.incrementsFor(SESSION_ID)).isEqualTo(1);

      CheckinScanResponse winnerResponse = accepted.get(0);
      CheckinScanResponse loserResponse = alreadyCheckedIn.get(0);
      CheckinScanRequest winnerRequest =
          winnerResponse.scanId().equals(scanIdA.toString()) ? requestA : requestB;
      CheckinScanRequest loserRequest =
          loserResponse.scanId().equals(scanIdA.toString()) ? requestA : requestB;

      CheckinScanResponse winnerReplay = checkinService.scanOnline(staffA, winnerRequest);
      CheckinScanResponse loserReplay = checkinService.scanOnline(staffB, loserRequest);

      assertThat(winnerReplay.result()).isEqualTo(CheckinResult.ACCEPTED);
      assertThat(loserReplay.result()).isEqualTo(CheckinResult.ALREADY_CHECKED_IN);
      assertThat(loserReplay.firstCheckedInAt()).isEqualTo(loserResponse.firstCheckedInAt());

      assertThat(checkinScanRepository.findByTicketId(ticketId)).hasSize(2);
      assertThat(jdbcTemplate.queryForObject("select count(*) from outbox_events", Integer.class))
          .isEqualTo(1);
      assertThat(counterPort.incrementsFor(SESSION_ID)).isEqualTo(1);
    } finally {
      executor.shutdownNow();
    }
  }

  @Test
  void concurrentRequestsWithSameScanIdReturnAcceptedOnceWithoutDuplicateSideEffects()
      throws Exception {
    UUID ticketId = UUID.randomUUID();
    ticketRepository.saveAndFlush(buildValidTicket(ticketId));

    UserContext staff = new UserContext(STAFF_ID, List.of("CHECKIN_STAFF"));
    UUID sharedScanId = UUID.randomUUID();
    CheckinScanRequest request =
        new CheckinScanRequest(
            sharedScanId.toString(),
            EVENT_ID.toString(),
            SESSION_ID.toString(),
            CheckinScan.Method.QR_SCAN,
            qrPayload(ticketId, SERVER_NOW),
            null,
            SERVER_NOW);

    CountDownLatch ready = new CountDownLatch(2);
    CountDownLatch start = new CountDownLatch(1);
    ExecutorService executor = Executors.newFixedThreadPool(2);
    try {
      Callable<CheckinScanResponse> task =
          () -> {
            ready.countDown();
            start.await(5, TimeUnit.SECONDS);
            return checkinService.scanOnline(staff, request);
          };

      Future<CheckinScanResponse> first = executor.submit(task);
      Future<CheckinScanResponse> second = executor.submit(task);
      assertThat(ready.await(5, TimeUnit.SECONDS)).isTrue();
      start.countDown();

      CheckinScanResponse firstResponse = first.get(15, TimeUnit.SECONDS);
      CheckinScanResponse secondResponse = second.get(15, TimeUnit.SECONDS);

      assertThat(firstResponse.scanId()).isEqualTo(sharedScanId.toString());
      assertThat(secondResponse.scanId()).isEqualTo(sharedScanId.toString());
      assertThat(firstResponse.result()).isEqualTo(CheckinResult.ACCEPTED);
      assertThat(secondResponse.result()).isEqualTo(CheckinResult.ACCEPTED);

      assertThat(checkinScanRepository.findByTicketId(ticketId)).hasSize(1);
      assertThat(jdbcTemplate.queryForObject("select count(*) from outbox_events", Integer.class))
          .isEqualTo(1);
      assertThat(ticketRepository.findById(ticketId).orElseThrow().getStatus())
          .isEqualTo(Ticket.Status.CHECKED_IN);
      assertThat(counterPort.incrementsFor(SESSION_ID)).isEqualTo(1);
    } finally {
      executor.shutdownNow();
    }
  }

  private Ticket buildValidTicket(UUID ticketId) {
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
        .status(Ticket.Status.VALID)
        .issuedAt(OPENS_AT.minusSeconds(3600))
        .build();
  }

  private String qrPayload(UUID ticketId, Instant at) {
    long step = dynamicQrVerifier.stepAt(at);
    return ticketId + "." + step + "." + dynamicQrVerifier.sign(QR_SECRET, ticketId, step);
  }

  @TestConfiguration
  static class ConcurrencyTestConfig {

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
    CheckinAccessPort checkinAccessPort() {
      return new StubAccessPort();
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

  private static final class StubAccessPort implements CheckinAccessPort {

    @Override
    public List<AccountCheckinAccess> listAccountCheckinAccess(UUID accountId) {
      return List.of(new AccountCheckinAccess(ORG_ID, "CHECKIN_STAFF", false, List.of(EVENT_ID)));
    }

    @Override
    public CheckinPermission checkEventCheckinPermission(
        UUID accountId, UUID eventId, UUID organizationId) {
      return new CheckinPermission(true, "CHECKIN_STAFF");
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
        throw new TicketException(com.tickeasy.common.exception.ErrorCode.TICKET_SESSION_NOT_FOUND);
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
