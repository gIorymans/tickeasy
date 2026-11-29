package com.tickeasy.ticketing.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.context.UserContext;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.ticketing.config.QrCredentialProperties;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.grpc.CheckinAccessPort;
import com.tickeasy.ticketing.grpc.CheckinEventCatalogPort;
import com.tickeasy.ticketing.model.dto.AccountCheckinAccess;
import com.tickeasy.ticketing.model.dto.CheckinEventResponse;
import com.tickeasy.ticketing.model.dto.CheckinEventSessionsInfo;
import com.tickeasy.ticketing.model.dto.CheckinEventSessionsResponse;
import com.tickeasy.ticketing.model.dto.CheckinEventSummaryInfo;
import com.tickeasy.ticketing.model.dto.CheckinPermission;
import com.tickeasy.ticketing.model.dto.CheckinResult;
import com.tickeasy.ticketing.model.dto.CheckinScanBatchItemRequest;
import com.tickeasy.ticketing.model.dto.CheckinScanBatchRequest;
import com.tickeasy.ticketing.model.dto.CheckinScanBatchResponse;
import com.tickeasy.ticketing.model.dto.CheckinScanRequest;
import com.tickeasy.ticketing.model.dto.CheckinScanResponse;
import com.tickeasy.ticketing.model.dto.CheckinSessionInfo;
import com.tickeasy.ticketing.model.dto.CheckinTicketPageResponse;
import com.tickeasy.ticketing.model.dto.CheckinTicketSearchResponse;
import com.tickeasy.ticketing.model.dto.LocalizedText;
import com.tickeasy.ticketing.model.dto.SessionCheckinStatsResponse;
import com.tickeasy.ticketing.model.dto.SessionSchedule;
import com.tickeasy.ticketing.model.dto.event.TicketCheckedInPayload;
import com.tickeasy.ticketing.model.entity.CheckinScan;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.repository.CheckinScanRepository;
import com.tickeasy.ticketing.repository.TicketRepository;
import com.tickeasy.ticketing.service.CheckinCounterPort;
import com.tickeasy.ticketing.service.CheckinPrivacyUtil;
import com.tickeasy.ticketing.service.DynamicQrVerifier;
import java.lang.reflect.Proxy;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalLong;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;

class CheckinServiceImplTest {

  private static final UUID STAFF_ID = UUID.fromString("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
  private static final UUID ORG_ID = UUID.fromString("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
  private static final UUID EVENT_ID = UUID.fromString("cccccccc-cccc-4ccc-8ccc-cccccccccccc");
  private static final UUID SESSION_ID = UUID.fromString("dddddddd-dddd-4ddd-8ddd-dddddddddddd");
  private static final UUID ORDER_ID = UUID.fromString("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee");
  private static final UUID TICKET_ID = UUID.fromString("ffffffff-ffff-4fff-8fff-ffffffffffff");
  private static final String QR_SECRET = "ticket-qr-secret-key";

  private static final Instant OPENS_AT = Instant.parse("2026-12-20T08:00:00Z");
  private static final Instant STARTS_AT = Instant.parse("2026-12-20T10:00:00Z");
  private static final Instant ENDS_AT = Instant.parse("2026-12-20T13:00:00Z");
  private static final Instant CLOSES_AT = Instant.parse("2026-12-20T12:00:00Z");
  private static final Instant SERVER_NOW = Instant.parse("2026-12-20T09:30:00Z");

  private FakeAccessPort accessPort;
  private FakeCatalogPort catalogPort;
  private FakeCounterPort counterPort;
  private FakeTicketStore ticketStore;
  private FakeScanStore scanStore;
  private RecordingOutboxWriter outboxWriter;
  private DynamicQrVerifier qrVerifier;
  private CheckinServiceImpl service;

  @BeforeEach
  void setUp() {
    accessPort = new FakeAccessPort();
    catalogPort = new FakeCatalogPort();
    counterPort = new FakeCounterPort();
    ticketStore = new FakeTicketStore();
    scanStore = new FakeScanStore();
    outboxWriter = new RecordingOutboxWriter();
    QrCredentialProperties qrProperties = new QrCredentialProperties();
    qrProperties.setStepSeconds(30);
    qrVerifier = new DynamicQrVerifier(qrProperties);
    CheckinPersistenceService persistenceService =
        new CheckinPersistenceService(
            ticketStore.proxy(), scanStore.proxy(), qrVerifier, outboxWriter);
    Clock clock = Clock.fixed(SERVER_NOW, ZoneOffset.UTC);
    service =
        new CheckinServiceImpl(
            accessPort,
            catalogPort,
            counterPort,
            ticketStore.proxy(),
            persistenceService,
            qrVerifier,
            clock);
  }

  @Test
  void listCheckinEventsCombinesOrgWideAndEventScopedAccesses() {
    UUID assignedEventId = UUID.randomUUID();
    UUID otherOrgId = UUID.randomUUID();
    accessPort.accountAccesses =
        List.of(
            new AccountCheckinAccess(ORG_ID, "ORG_MANAGER", true, List.of()),
            new AccountCheckinAccess(otherOrgId, "CHECKIN_STAFF", false, List.of(assignedEventId)));
    catalogPort.checkinEvents =
        List.of(
            new CheckinEventSummaryInfo(
                EVENT_ID,
                ORG_ID,
                "org-event",
                "PUBLISHED",
                new LocalizedText("Su kien A", "Event A"),
                new LocalizedText("San A", "Venue A"),
                null,
                null,
                "https://cdn.example/a.png"),
            new CheckinEventSummaryInfo(
                assignedEventId,
                otherOrgId,
                "staff-event",
                "PUBLISHED",
                new LocalizedText("Su kien B", "Event B"),
                null,
                null,
                null,
                null));

    List<CheckinEventResponse> events = service.listCheckinEvents(STAFF_ID);

    assertThat(events).hasSize(2);
    assertThat(events.get(0).role()).isEqualTo("ORG_MANAGER");
    assertThat(events.get(0).canCheckin()).isTrue();
    assertThat(events.get(1).role()).isEqualTo("CHECKIN_STAFF");
  }

  @Test
  void listCheckinEventSessionsChecksPermissionWithCatalogOrganization() {
    UserContext actor = new UserContext(STAFF_ID, List.of("ORG_MANAGER"));
    CheckinSessionInfo sessionInfo =
        new CheckinSessionInfo(SESSION_ID, 1, STARTS_AT, ENDS_AT, OPENS_AT, CLOSES_AT, "SCHEDULED");
    catalogPort.sessionsByEvent.put(
        EVENT_ID, new CheckinEventSessionsInfo(EVENT_ID, ORG_ID, List.of(sessionInfo)));
    accessPort.permissions.put(
        permissionKey(STAFF_ID, EVENT_ID, ORG_ID), new CheckinPermission(true, "ORG_MANAGER"));

    CheckinEventSessionsResponse response = service.listCheckinEventSessions(actor, EVENT_ID);

    assertThat(response.eventId()).isEqualTo(EVENT_ID.toString());
    assertThat(response.sessions()).hasSize(1);
    assertThat(response.serverTime()).isEqualTo(SERVER_NOW);
  }

  @Test
  void listSessionTicketsMasksPiiAndReturnsPhoneHashAndQrSecret() {
    UserContext actor = new UserContext(STAFF_ID, List.of("CHECKIN_STAFF"));
    configureAuthorizedSession(true, "SCHEDULED");
    ticketStore.put(buildTicket(Ticket.Status.VALID, null));

    CheckinTicketPageResponse page =
        service.listSessionTickets(actor, EVENT_ID, SESSION_ID, 0, 500);

    assertThat(page.content()).hasSize(1);
    assertThat(page.content().get(0).qrSecretHash()).isEqualTo(QR_SECRET);
    assertThat(page.content().get(0).customerNameMasked()).isEqualTo("N***** V** A*");
    assertThat(page.content().get(0).customerPhoneMasked()).isEqualTo("090****567");
    assertThat(page.content().get(0).customerPhoneHash())
        .isEqualTo(CheckinPrivacyUtil.hashPhone("0901234567"));
    assertThat(page.content().get(0).toString()).doesNotContain(QR_SECRET);
    assertThat(page.serverTime()).isEqualTo(SERVER_NOW);
  }

  @Test
  void searchSessionTicketsSupportsOrderUuidPhoneAndHash() {
    UserContext actor = new UserContext(STAFF_ID, List.of("CHECKIN_STAFF"));
    configureAuthorizedSession(true, "SCHEDULED");
    ticketStore.put(buildTicket(Ticket.Status.VALID, null));

    CheckinTicketSearchResponse byOrder =
        service.searchSessionTickets(actor, EVENT_ID, SESSION_ID, ORDER_ID.toString());
    CheckinTicketSearchResponse byPhone =
        service.searchSessionTickets(actor, EVENT_ID, SESSION_ID, "0901");
    CheckinTicketSearchResponse byHash =
        service.searchSessionTickets(
            actor, EVENT_ID, SESSION_ID, CheckinPrivacyUtil.hashPhone("0901234567"));

    assertThat(byOrder.total()).isEqualTo(1);
    assertThat(byPhone.total()).isEqualTo(1);
    assertThat(byHash.total()).isEqualTo(1);
  }

  @Test
  void scanOnlineAcceptsValidTicketAtomicallyIncrementsCounterAndWritesOutbox() {
    UserContext actor = new UserContext(STAFF_ID, List.of("CHECKIN_STAFF"));
    configureAuthorizedSession(true, "SCHEDULED");
    UUID scanId = UUID.randomUUID();
    Instant scannedAt = SERVER_NOW.minusSeconds(2);
    ticketStore.put(buildTicket(Ticket.Status.VALID, null));

    CheckinScanRequest request =
        new CheckinScanRequest(
            scanId.toString(),
            EVENT_ID.toString(),
            SESSION_ID.toString(),
            CheckinScan.Method.QR_SCAN,
            qrPayload(TICKET_ID, SERVER_NOW),
            null,
            scannedAt);

    CheckinScanResponse response = service.scanOnline(actor, request);

    assertThat(response.result()).isEqualTo(CheckinResult.ACCEPTED);
    assertThat(response.ticketId()).isEqualTo(TICKET_ID.toString());
    assertThat(response.customerNameMasked()).isEqualTo("N***** V** A*");
    assertThat(counterPort.incrementsFor(SESSION_ID)).isEqualTo(1);
    assertThat(outboxWriter.messages).hasSize(1);
    OutboxMessage message = outboxWriter.messages.get(0);
    assertThat(message.topic()).isEqualTo(KafkaTopics.TICKET_TOPIC);
    assertThat(message.eventType())
        .isEqualTo(CheckinPersistenceService.EVENT_TYPE_TICKET_CHECKED_IN);
    TicketCheckedInPayload payload = (TicketCheckedInPayload) message.payload();
    assertThat(payload.syncedFromOffline()).isFalse();
    assertThat(payload.syncBatchId()).isNull();
    assertThat(payload.scannedAt()).isEqualTo(scannedAt);
  }

  @Test
  void scanOnlineIsIdempotentByScanId() {
    UserContext actor = new UserContext(STAFF_ID, List.of("CHECKIN_STAFF"));
    configureAuthorizedSession(true, "SCHEDULED");
    UUID scanId = UUID.randomUUID();
    Instant firstAt = SERVER_NOW.minusSeconds(10);
    ticketStore.put(buildTicket(Ticket.Status.CHECKED_IN, firstAt));
    scanStore.put(
        CheckinScan.builder()
            .id(scanId)
            .ticketId(TICKET_ID)
            .staffAccountId(STAFF_ID)
            .method(CheckinScan.Method.QR_SCAN)
            .scannedAt(firstAt)
            .result(CheckinResult.ACCEPTED.name())
            .build());

    CheckinScanResponse response =
        service.scanOnline(
            actor,
            new CheckinScanRequest(
                scanId.toString(),
                EVENT_ID.toString(),
                SESSION_ID.toString(),
                CheckinScan.Method.QR_SCAN,
                qrPayload(TICKET_ID, SERVER_NOW),
                null,
                SERVER_NOW));

    assertThat(response.result()).isEqualTo(CheckinResult.ACCEPTED);
    assertThat(ticketStore.markCheckedInCalls).isZero();
    assertThat(outboxWriter.messages).isEmpty();
    assertThat(counterPort.incrementsFor(SESSION_ID)).isZero();
  }

  @Test
  void scanOnlineReturnsAlreadyCheckedInWhenConcurrentUpdateAffectsZeroRows() {
    UserContext actor = new UserContext(STAFF_ID, List.of("CHECKIN_STAFF"));
    configureAuthorizedSession(true, "SCHEDULED");
    UUID scanId = UUID.randomUUID();
    Instant otherGateAt = SERVER_NOW.minusSeconds(1);
    ticketStore.put(buildTicket(Ticket.Status.VALID, null));
    ticketStore.concurrentWinnerAt = otherGateAt;

    CheckinScanResponse response =
        service.scanOnline(
            actor,
            new CheckinScanRequest(
                scanId.toString(),
                EVENT_ID.toString(),
                SESSION_ID.toString(),
                CheckinScan.Method.QR_SCAN,
                qrPayload(TICKET_ID, SERVER_NOW),
                null,
                SERVER_NOW));

    assertThat(response.result()).isEqualTo(CheckinResult.ALREADY_CHECKED_IN);
    assertThat(response.firstCheckedInAt()).isEqualTo(otherGateAt);
    assertThat(outboxWriter.messages).isEmpty();
    assertThat(counterPort.incrementsFor(SESSION_ID)).isZero();
  }

  @Test
  void scanOnlineThrowsForbiddenWhenAccessDeniedAndConflictOutsideWindow() {
    UserContext actor = new UserContext(STAFF_ID, List.of("CHECKIN_STAFF"));
    configureAuthorizedSession(false, "SCHEDULED");

    CheckinScanRequest request =
        new CheckinScanRequest(
            UUID.randomUUID().toString(),
            EVENT_ID.toString(),
            SESSION_ID.toString(),
            CheckinScan.Method.QR_SCAN,
            qrPayload(TICKET_ID, SERVER_NOW),
            null,
            SERVER_NOW);

    assertThatThrownBy(() -> service.scanOnline(actor, request))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.CHECKIN_ACCESS_DENIED);

    accessPort.permissions.put(
        permissionKey(STAFF_ID, EVENT_ID, ORG_ID), new CheckinPermission(true, "CHECKIN_STAFF"));
    catalogPort.sessions.put(
        SESSION_ID,
        new SessionSchedule(
            SESSION_ID,
            EVENT_ID,
            STARTS_AT,
            ENDS_AT,
            SERVER_NOW.plusSeconds(60),
            CLOSES_AT,
            "SCHEDULED",
            null,
            null,
            null,
            null,
            null,
            null,
            null,
            ORG_ID));

    assertThatThrownBy(() -> service.scanOnline(actor, request))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.CHECKIN_SESSION_UNAVAILABLE);
  }

  @Test
  void scanOnlineReturnsInvalidWithoutInsertingScanWhenTicketDoesNotExist() {
    UserContext actor = new UserContext(STAFF_ID, List.of("CHECKIN_STAFF"));
    configureAuthorizedSession(true, "SCHEDULED");
    UUID scanId = UUID.randomUUID();

    CheckinScanResponse response =
        service.scanOnline(
            actor,
            new CheckinScanRequest(
                scanId.toString(),
                EVENT_ID.toString(),
                SESSION_ID.toString(),
                CheckinScan.Method.QR_SCAN,
                qrPayload(TICKET_ID, SERVER_NOW),
                null,
                SERVER_NOW));

    assertThat(response.result()).isEqualTo(CheckinResult.INVALID);
    assertThat(response.ticketId()).isNull();
    assertThat(scanStore.scans).isEmpty();
  }

  @Test
  void syncOfflineBatchAppliesFirstScanWinsWithoutReincrementingCounterOrOutbox() {
    UserContext actor = new UserContext(STAFF_ID, List.of("CHECKIN_STAFF"));
    configureAuthorizedSession(false, "SCHEDULED");
    Instant existingCheckinAt = Instant.parse("2026-12-20T09:10:00Z");
    Instant earlierOfflineAt = Instant.parse("2026-12-20T09:05:00Z");
    Instant laterOfflineAt = Instant.parse("2026-12-20T09:15:00Z");
    UUID existingOnlineScanId = UUID.fromString("00000000-0000-4000-8000-000000000000");
    UUID earlierScanId = UUID.fromString("10000000-0000-4000-8000-000000000001");
    UUID laterScanId = UUID.fromString("20000000-0000-4000-8000-000000000002");
    UUID missingScanId = UUID.fromString("30000000-0000-4000-8000-000000000003");
    UUID missingTicketId = UUID.fromString("99999999-9999-4999-8999-999999999999");

    ticketStore.put(buildTicket(Ticket.Status.CHECKED_IN, existingCheckinAt));
    scanStore.put(
        CheckinScan.builder()
            .id(existingOnlineScanId)
            .ticketId(TICKET_ID)
            .staffAccountId(STAFF_ID)
            .method(CheckinScan.Method.QR_SCAN)
            .scannedAt(existingCheckinAt)
            .result(CheckinResult.ACCEPTED.name())
            .build());

    CheckinScanBatchRequest request =
        new CheckinScanBatchRequest(
            "batch-1",
            EVENT_ID.toString(),
            SESSION_ID.toString(),
            List.of(
                new CheckinScanBatchItemRequest(
                    laterScanId.toString(),
                    CheckinScan.Method.QR_SCAN,
                    qrPayload(TICKET_ID, laterOfflineAt),
                    null,
                    laterOfflineAt),
                new CheckinScanBatchItemRequest(
                    missingScanId.toString(),
                    CheckinScan.Method.MANUAL,
                    null,
                    missingTicketId.toString(),
                    earlierOfflineAt.plusSeconds(10)),
                new CheckinScanBatchItemRequest(
                    earlierScanId.toString(),
                    CheckinScan.Method.QR_SCAN,
                    qrPayload(TICKET_ID, earlierOfflineAt),
                    null,
                    earlierOfflineAt)));

    CheckinScanBatchResponse response = service.syncOfflineBatch(actor, request);

    assertThat(response.accessRevoked()).isTrue();
    assertThat(response.results()).hasSize(3);
    assertThat(response.results().get(0).scanId()).isEqualTo(earlierScanId.toString());
    assertThat(response.results().get(0).result()).isEqualTo(CheckinResult.ACCEPTED);
    assertThat(response.results().get(0).checkedInAt()).isEqualTo(earlierOfflineAt);
    assertThat(response.results().get(1).scanId()).isEqualTo(missingScanId.toString());
    assertThat(response.results().get(1).result()).isEqualTo(CheckinResult.INVALID);
    assertThat(response.results().get(2).scanId()).isEqualTo(laterScanId.toString());
    assertThat(response.results().get(2).result()).isEqualTo(CheckinResult.ALREADY_CHECKED_IN);
    assertThat(response.results().get(2).checkedInAt()).isEqualTo(earlierOfflineAt);

    assertThat(scanStore.scans.get(existingOnlineScanId).getResult())
        .isEqualTo(CheckinResult.ALREADY_CHECKED_IN.name());
    assertThat(scanStore.scans.get(earlierScanId).getResult())
        .isEqualTo(CheckinResult.ACCEPTED.name());
    assertThat(ticketStore.tickets.get(TICKET_ID).getCheckedInAt()).isEqualTo(earlierOfflineAt);
    assertThat(outboxWriter.messages).isEmpty();
    assertThat(counterPort.incrementsFor(SESSION_ID)).isZero();
  }

  @Test
  void syncOfflineBatchProcessesValidManualScanAndRejectsEmptyOrOversizedBatch() {
    UserContext actor = new UserContext(STAFF_ID, List.of("CHECKIN_STAFF"));
    configureAuthorizedSession(true, "SCHEDULED");

    assertThatThrownBy(
            () ->
                service.syncOfflineBatch(
                    actor,
                    new CheckinScanBatchRequest(
                        "empty", EVENT_ID.toString(), SESSION_ID.toString(), List.of())))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.CHECKIN_BATCH_TOO_LARGE);

    UUID scanId = UUID.randomUUID();
    Instant manualAt = Instant.parse("2026-12-20T09:05:00Z");
    ticketStore.put(buildTicket(Ticket.Status.VALID, null));

    CheckinScanBatchResponse response =
        service.syncOfflineBatch(
            actor,
            new CheckinScanBatchRequest(
                "batch-manual",
                EVENT_ID.toString(),
                SESSION_ID.toString(),
                List.of(
                    new CheckinScanBatchItemRequest(
                        scanId.toString(),
                        CheckinScan.Method.MANUAL,
                        null,
                        TICKET_ID.toString(),
                        manualAt))));

    assertThat(response.accessRevoked()).isFalse();
    assertThat(response.results()).hasSize(1);
    assertThat(response.results().get(0).result()).isEqualTo(CheckinResult.ACCEPTED);
    assertThat(counterPort.incrementsFor(SESSION_ID)).isEqualTo(1);
    assertThat(outboxWriter.messages).hasSize(1);
    TicketCheckedInPayload payload =
        (TicketCheckedInPayload) outboxWriter.messages.get(0).payload();
    assertThat(payload.syncedFromOffline()).isTrue();
    assertThat(payload.syncBatchId()).isEqualTo("batch-manual");
    assertThat(payload.method()).isEqualTo("MANUAL");
  }

  @Test
  void getSessionCheckinStatsReadsRedisAndFallsBackToDatabaseWhenMissing() {
    UserContext actor = new UserContext(STAFF_ID, List.of("ORG_MANAGER"));
    configureAuthorizedSession(true, "SCHEDULED");
    for (int i = 0; i < 4; i++) {
      Ticket t = buildTicket(Ticket.Status.VALID, null);
      t.setId(UUID.randomUUID());
      ticketStore.put(t);
    }
    Ticket checkedIn = buildTicket(Ticket.Status.CHECKED_IN, SERVER_NOW);
    checkedIn.setId(UUID.randomUUID());
    ticketStore.put(checkedIn);

    counterPort.counts.put(SESSION_ID, 2L);
    SessionCheckinStatsResponse cachedStats = service.getSessionCheckinStats(actor, SESSION_ID);
    assertThat(cachedStats.totalTickets()).isEqualTo(5L);
    assertThat(cachedStats.checkedInTickets()).isEqualTo(2L);
    assertThat(cachedStats.remainingTickets()).isEqualTo(3L);
    assertThat(cachedStats.checkinRateBp()).isEqualTo(4000);

    counterPort.counts.remove(SESSION_ID);
    SessionCheckinStatsResponse fallbackStats = service.getSessionCheckinStats(actor, SESSION_ID);
    assertThat(fallbackStats.checkedInTickets()).isEqualTo(1L);
    assertThat(fallbackStats.remainingTickets()).isEqualTo(4L);
    assertThat(fallbackStats.checkinRateBp()).isEqualTo(2000);
  }

  @Test
  void crossOrgManagerCannotListTicketsOrScanOtherOrgEvent() {
    UUID otherOrgId = UUID.fromString("99999999-9999-4999-8999-999999999999");
    UUID orgBManagerId = UUID.fromString("88888888-8888-4888-8888-888888888888");
    UserContext orgBActor = new UserContext(orgBManagerId, List.of("ORG_MANAGER"), otherOrgId);
    configureAuthorizedSession(true, "SCHEDULED");
    ticketStore.put(buildTicket(Ticket.Status.VALID, null));

    accessPort.permissions.put(
        permissionKey(orgBManagerId, EVENT_ID, otherOrgId),
        new CheckinPermission(true, "ORG_MANAGER"));

    assertThatThrownBy(() -> service.listSessionTickets(orgBActor, EVENT_ID, SESSION_ID, 0, 50))
        .isInstanceOf(TicketException.class)
        .satisfies(
            ex ->
                assertThat(((TicketException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.CHECKIN_ACCESS_DENIED));

    CheckinScanRequest scanRequest =
        new CheckinScanRequest(
            UUID.randomUUID().toString(),
            EVENT_ID.toString(),
            SESSION_ID.toString(),
            CheckinScan.Method.QR_SCAN,
            qrPayload(TICKET_ID, SERVER_NOW),
            null,
            SERVER_NOW);
    assertThatThrownBy(() -> service.scanOnline(orgBActor, scanRequest))
        .isInstanceOf(TicketException.class)
        .satisfies(
            ex ->
                assertThat(((TicketException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.CHECKIN_ACCESS_DENIED));
  }

  private void configureAuthorizedSession(boolean allowed, String status) {
    SessionSchedule schedule =
        new SessionSchedule(
            SESSION_ID,
            EVENT_ID,
            STARTS_AT,
            ENDS_AT,
            OPENS_AT,
            CLOSES_AT,
            status,
            new LocalizedText("Su kien", "Event"),
            "event",
            "PUBLISHED",
            null,
            null,
            null,
            null,
            ORG_ID);
    catalogPort.sessions.put(SESSION_ID, schedule);
    accessPort.permissions.put(
        permissionKey(STAFF_ID, EVENT_ID, ORG_ID),
        allowed ? new CheckinPermission(true, "ORG_MANAGER") : new CheckinPermission(false, ""));
  }

  private String qrPayload(UUID ticketId, Instant at) {
    long step = qrVerifier.stepAt(at);
    return ticketId + "." + step + "." + qrVerifier.sign(QR_SECRET, ticketId, step);
  }

  private Ticket buildTicket(Ticket.Status status, Instant checkedInAt) {
    return Ticket.builder()
        .id(TICKET_ID)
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

  private static String permissionKey(UUID accountId, UUID eventId, UUID orgId) {
    return accountId + ":" + eventId + ":" + orgId;
  }

  private static final class FakeAccessPort implements CheckinAccessPort {
    private List<AccountCheckinAccess> accountAccesses = List.of();
    private final Map<String, CheckinPermission> permissions = new HashMap<>();

    @Override
    public List<AccountCheckinAccess> listAccountCheckinAccess(UUID accountId) {
      return accountAccesses;
    }

    @Override
    public CheckinPermission checkEventCheckinPermission(
        UUID accountId, UUID eventId, UUID organizationId) {
      return permissions.getOrDefault(
          permissionKey(accountId, eventId, organizationId), new CheckinPermission(false, ""));
    }
  }

  private static final class FakeCatalogPort implements CheckinEventCatalogPort {
    private final Map<UUID, SessionSchedule> sessions = new HashMap<>();
    private List<CheckinEventSummaryInfo> checkinEvents = List.of();
    private final Map<UUID, CheckinEventSessionsInfo> sessionsByEvent = new HashMap<>();

    @Override
    public SessionSchedule getSession(UUID sessionId) {
      SessionSchedule schedule = sessions.get(sessionId);
      if (schedule == null) {
        throw new TicketException(ErrorCode.TICKET_SESSION_NOT_FOUND);
      }
      return schedule;
    }

    @Override
    public List<CheckinEventSummaryInfo> listCheckinEvents(
        Collection<UUID> organizationIds, Collection<UUID> eventIds) {
      return checkinEvents;
    }

    @Override
    public Optional<CheckinEventSessionsInfo> findSessionsByEvent(UUID eventId) {
      return Optional.ofNullable(sessionsByEvent.get(eventId));
    }
  }

  private static final class FakeCounterPort implements CheckinCounterPort {
    private final Map<UUID, Long> counts = new HashMap<>();
    private final Map<UUID, Integer> increments = new HashMap<>();

    @Override
    public void increment(UUID sessionId) {
      increments.merge(sessionId, 1, Integer::sum);
      counts.merge(sessionId, 1L, Long::sum);
    }

    @Override
    public OptionalLong getCount(UUID sessionId) {
      Long value = counts.get(sessionId);
      return value == null ? OptionalLong.empty() : OptionalLong.of(value);
    }

    private int incrementsFor(UUID sessionId) {
      return increments.getOrDefault(sessionId, 0);
    }
  }

  private static final class RecordingOutboxWriter implements OutboxWriter {
    private final List<OutboxMessage> messages = new ArrayList<>();

    @Override
    public UUID write(OutboxMessage message) {
      messages.add(message);
      return UUID.randomUUID();
    }
  }

  private static final class FakeTicketStore {
    private final Map<UUID, Ticket> tickets = new LinkedHashMap<>();
    private Instant concurrentWinnerAt;
    private int markCheckedInCalls;

    private void put(Ticket ticket) {
      tickets.put(ticket.getId(), ticket);
    }

    private TicketRepository proxy() {
      return (TicketRepository)
          Proxy.newProxyInstance(
              TicketRepository.class.getClassLoader(),
              new Class<?>[] {TicketRepository.class},
              (proxy, method, args) -> handle(method.getName(), args));
    }

    private Object handle(String name, Object[] args) {
      return switch (name) {
        case "findById", "findByIdForUpdate" -> Optional.ofNullable(tickets.get((UUID) args[0]));
        case "save" -> {
          Ticket ticket = (Ticket) args[0];
          tickets.put(ticket.getId(), ticket);
          yield ticket;
        }
        case "findByEventIdAndSessionId" -> {
          UUID eventId = (UUID) args[0];
          UUID sessionId = (UUID) args[1];
          List<Ticket> matched =
              tickets.values().stream()
                  .filter(t -> t.getEventId().equals(eventId) && t.getSessionId().equals(sessionId))
                  .sorted(Comparator.comparing(Ticket::getId))
                  .toList();
          if (args.length == 3 && args[2] instanceof Pageable pageable) {
            yield new PageImpl<>(matched, pageable, matched.size());
          }
          yield matched;
        }
        case "findByEventIdAndSessionIdAndOrderIdOrderByIdAsc" -> {
          UUID eventId = (UUID) args[0];
          UUID sessionId = (UUID) args[1];
          UUID orderId = (UUID) args[2];
          yield tickets.values().stream()
              .filter(
                  t ->
                      t.getEventId().equals(eventId)
                          && t.getSessionId().equals(sessionId)
                          && t.getOrderId().equals(orderId))
              .sorted(Comparator.comparing(Ticket::getId))
              .toList();
        }
        case "searchByNameOrPhone", "searchByNameOrPhoneDigits" -> {
          UUID eventId = (UUID) args[0];
          UUID sessionId = (UUID) args[1];
          String textPattern = ((String) args[2]).replace("%", "").toLowerCase(Locale.ROOT);
          String digitsPattern = args.length == 5 ? ((String) args[3]).replace("%", "") : "";
          yield tickets.values().stream()
              .filter(t -> t.getEventId().equals(eventId) && t.getSessionId().equals(sessionId))
              .filter(
                  t ->
                      (t.getCustomerName() != null
                              && t.getCustomerName().toLowerCase(Locale.ROOT).contains(textPattern))
                          || t.getCustomerPhone().toLowerCase(Locale.ROOT).contains(textPattern)
                          || (!digitsPattern.isEmpty()
                              && t.getCustomerPhone()
                                  .replaceAll("\\D", "")
                                  .contains(digitsPattern)))
              .sorted(Comparator.comparing(Ticket::getId))
              .toList();
        }
        case "markCheckedInIfValid" -> {
          markCheckedInCalls++;
          UUID ticketId = (UUID) args[0];
          Instant checkedInAt = (Instant) args[1];
          Ticket ticket = tickets.get(ticketId);
          if (concurrentWinnerAt != null && ticket != null) {
            ticket.setStatus(Ticket.Status.CHECKED_IN);
            ticket.setCheckedInAt(concurrentWinnerAt);
            yield 0;
          }
          if (ticket != null && ticket.getStatus() == Ticket.Status.VALID) {
            ticket.setStatus(Ticket.Status.CHECKED_IN);
            ticket.setCheckedInAt(checkedInAt);
            yield 1;
          }
          yield 0;
        }
        case "countBySessionIdAndStatus" -> {
          UUID sessionId = (UUID) args[0];
          Ticket.Status status = (Ticket.Status) args[1];
          yield tickets.values().stream()
              .filter(t -> t.getSessionId().equals(sessionId) && t.getStatus() == status)
              .count();
        }
        case "countBySessionIdAndStatusNot" -> {
          UUID sessionId = (UUID) args[0];
          Ticket.Status status = (Ticket.Status) args[1];
          yield tickets.values().stream()
              .filter(t -> t.getSessionId().equals(sessionId) && t.getStatus() != status)
              .count();
        }
        default ->
            throw new UnsupportedOperationException("Unexpected TicketRepository call: " + name);
      };
    }
  }

  private static final class FakeScanStore {
    private final Map<UUID, CheckinScan> scans = new LinkedHashMap<>();

    private void put(CheckinScan scan) {
      scans.put(scan.getId(), scan);
    }

    private CheckinScanRepository proxy() {
      return (CheckinScanRepository)
          Proxy.newProxyInstance(
              CheckinScanRepository.class.getClassLoader(),
              new Class<?>[] {CheckinScanRepository.class},
              (proxy, method, args) -> handle(method.getName(), args));
    }

    private Object handle(String name, Object[] args) {
      return switch (name) {
        case "findById" -> Optional.ofNullable(scans.get((UUID) args[0]));
        case "save" -> {
          CheckinScan scan = (CheckinScan) args[0];
          scans.put(scan.getId(), scan);
          yield scan;
        }
        case "updateResultByTicketIdAndResult" -> {
          UUID ticketId = (UUID) args[0];
          String previous = (String) args[1];
          String next = (String) args[2];
          int updated = 0;
          for (CheckinScan scan : scans.values()) {
            if (scan.getTicketId().equals(ticketId) && scan.getResult().equals(previous)) {
              scan.setResult(next);
              updated++;
            }
          }
          yield updated;
        }
        default ->
            throw new UnsupportedOperationException(
                "Unexpected CheckinScanRepository call: " + name);
      };
    }
  }
}
