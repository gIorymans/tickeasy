package com.tickeasy.ticketing.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.enums.UserRole;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.storage.ObjectStorageException;
import com.tickeasy.common.storage.ObjectStorageService;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.grpc.CheckinEventCatalogPort;
import com.tickeasy.ticketing.grpc.OrganizationAccessPort;
import com.tickeasy.ticketing.model.dto.AttendeeExportFilters;
import com.tickeasy.ticketing.model.dto.AttendeeExportResponse;
import com.tickeasy.ticketing.model.dto.CheckinEventSessionsInfo;
import com.tickeasy.ticketing.model.dto.CheckinEventSummaryInfo;
import com.tickeasy.ticketing.model.dto.CreateAttendeeExportRequest;
import com.tickeasy.ticketing.model.dto.OrganizationAccess;
import com.tickeasy.ticketing.model.dto.SessionSchedule;
import com.tickeasy.ticketing.model.entity.AttendeeExport;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.repository.AttendeeExportRepository;
import com.tickeasy.ticketing.repository.TicketRepository;
import com.tickeasy.ticketing.service.AttendeeAccessGuard;
import java.io.IOException;
import java.io.InputStream;
import java.lang.reflect.Proxy;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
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
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.BeansException;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.task.TaskRejectedException;

class AttendeeExportServiceImplTest {

  private static final UUID ORG_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID OTHER_ORG_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID ACCOUNT_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID EVENT_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final UUID OTHER_EVENT_ID =
      UUID.fromString("55555555-5555-4555-8555-555555555555");
  private static final UUID SESSION_ID = UUID.fromString("66666666-6666-4666-8666-666666666666");
  private static final Instant NOW = Instant.parse("2026-11-27T08:00:00Z");

  private FakeOrganizationAccessPort accessPort;
  private FakeCatalogPort catalogPort;
  private FakeTicketStore ticketStore;
  private FakeExportStore exportStore;
  private FakeObjectStorageService storageService;
  private AttendeeExportPersistenceService persistenceService;
  private RecordingExportWorker recordingWorker;
  private AttendeeExportWorker realWorker;
  private AttendeeExportServiceImpl service;

  @BeforeEach
  void setUp() {
    accessPort = new FakeOrganizationAccessPort();
    catalogPort = new FakeCatalogPort();
    ticketStore = new FakeTicketStore();
    exportStore = new FakeExportStore();
    storageService = new FakeObjectStorageService();
    persistenceService = new AttendeeExportPersistenceService(exportStore.proxy());
    Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);
    AttendeeAccessGuard accessGuard = new AttendeeAccessGuard(accessPort, catalogPort);

    recordingWorker =
        new RecordingExportWorker(
            persistenceService, ticketStore.proxy(), providerOf(storageService), clock);
    realWorker =
        new AttendeeExportWorker(
            persistenceService, ticketStore.proxy(), providerOf(storageService), clock);
    service =
        new AttendeeExportServiceImpl(
            accessGuard, persistenceService, recordingWorker, providerOf(storageService), clock);

    catalogPort.events.put(EVENT_ID, new CheckinEventSessionsInfo(EVENT_ID, ORG_ID, List.of()));
    accessPort.accessByKey.put(
        key(ORG_ID, ACCOUNT_ID), new OrganizationAccess(UserRole.ORG_MANAGER, Set.of()));
  }

  @Test
  void createExportSavesPendingJobAndTriggersAsyncWorker() {
    CreateAttendeeExportRequest request =
        new CreateAttendeeExportRequest(SESSION_ID.toString(), "VIP", "VALID", "Nguyen");

    AttendeeExportResponse response = service.createExport(ORG_ID, ACCOUNT_ID, EVENT_ID, request);

    assertThat(response.status()).isEqualTo(AttendeeExport.Status.PENDING);
    assertThat(response.eventId()).isEqualTo(EVENT_ID.toString());
    assertThat(response.downloadUrl()).isNull();
    assertThat(response.createdAt()).isEqualTo(NOW);

    UUID exportId = UUID.fromString(response.exportId());
    assertThat(recordingWorker.triggeredExportIds).containsExactly(exportId);
    AttendeeExport saved = exportStore.exports.get(exportId);
    assertThat(saved).isNotNull();
    assertThat(saved.getOrgId()).isEqualTo(ORG_ID);
    assertThat(saved.getRequestedBy()).isEqualTo(ACCOUNT_ID);
    assertThat(saved.getFiltersJson().sessionId()).isEqualTo(SESSION_ID);
    assertThat(saved.getFiltersJson().ticketClass()).isEqualTo("VIP");
    assertThat(saved.getFiltersJson().status()).isEqualTo(Ticket.Status.VALID);
  }

  @Test
  void createExportFailsFastWhenStorageIsUnavailable() {
    AttendeeExportServiceImpl serviceWithoutStorage =
        new AttendeeExportServiceImpl(
            new AttendeeAccessGuard(accessPort, catalogPort),
            persistenceService,
            recordingWorker,
            providerOf(null),
            Clock.fixed(NOW, ZoneOffset.UTC));

    assertThatThrownBy(
            () ->
                serviceWithoutStorage.createExport(
                    ORG_ID,
                    ACCOUNT_ID,
                    EVENT_ID,
                    new CreateAttendeeExportRequest(null, null, null, null)))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.TICKET_EXPORT_STORAGE_UNAVAILABLE);

    assertThat(exportStore.exports).isEmpty();
    assertThat(recordingWorker.triggeredExportIds).isEmpty();
  }

  @Test
  void createAndGetExportEnforceManagerRoleAndEventAssignment() {
    accessPort.accessByKey.put(
        key(ORG_ID, ACCOUNT_ID), new OrganizationAccess(UserRole.CHECKIN_STAFF, Set.of(EVENT_ID)));
    assertThatThrownBy(
            () ->
                service.createExport(
                    ORG_ID,
                    ACCOUNT_ID,
                    EVENT_ID,
                    new CreateAttendeeExportRequest(null, null, null, null)))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.FORBIDDEN);

    accessPort.accessByKey.put(
        key(ORG_ID, ACCOUNT_ID),
        new OrganizationAccess(UserRole.EVENT_MANAGER, Set.of(OTHER_EVENT_ID)));
    assertThatThrownBy(
            () ->
                service.createExport(
                    ORG_ID,
                    ACCOUNT_ID,
                    EVENT_ID,
                    new CreateAttendeeExportRequest(null, null, null, null)))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.FORBIDDEN);

    accessPort.accessByKey.put(
        key(ORG_ID, ACCOUNT_ID), new OrganizationAccess(UserRole.EVENT_MANAGER, Set.of(EVENT_ID)));
    AttendeeExportResponse created =
        service.createExport(
            ORG_ID, ACCOUNT_ID, EVENT_ID, new CreateAttendeeExportRequest(null, null, null, null));
    assertThat(created.status()).isEqualTo(AttendeeExport.Status.PENDING);
  }

  @Test
  void workerWritesUtf8BomCsvAcrossPagesSanitizesFormulasAndUploadsToMinio() {
    UUID exportId = UUID.randomUUID();
    AttendeeExport pending =
        AttendeeExport.builder()
            .id(exportId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .requestedBy(ACCOUNT_ID)
            .status(AttendeeExport.Status.PENDING)
            .filtersJson(new AttendeeExportFilters(null, null, null, null))
            .fileName("attendees-" + EVENT_ID + "-" + exportId + ".csv")
            .createdAt(NOW)
            .build();
    exportStore.exports.put(exportId, pending);

    Ticket injectionTicket =
        Ticket.builder()
            .id(UUID.fromString("00000000-0000-4000-8000-000000000001"))
            .orderId(UUID.fromString("10000000-0000-4000-8000-000000000001"))
            .orderItemId(UUID.randomUUID())
            .eventId(EVENT_ID)
            .sessionId(SESSION_ID)
            .ticketClassName("+VIP, \"Gold\"")
            .seatLabel(" \t=SUM(A1)")
            .customerName("=cmd|'/C calc'!A0")
            .customerPhone("0901234567")
            .customerEmail("-evil@example.com")
            .qrSecretHash("secret")
            .status(Ticket.Status.CHECKED_IN)
            .issuedAt(NOW.minusSeconds(600))
            .checkedInAt(NOW.minusSeconds(60))
            .build();
    Ticket atTicket =
        Ticket.builder()
            .id(UUID.fromString("00000000-0000-4000-8000-000000000002"))
            .orderId(UUID.fromString("10000000-0000-4000-8000-000000000002"))
            .orderItemId(UUID.randomUUID())
            .eventId(EVENT_ID)
            .sessionId(SESSION_ID)
            .ticketClassName("@EarlyBird")
            .seatLabel("B12")
            .customerName("Nguyen Van Binh")
            .customerPhone("0987654321")
            .customerEmail("binh@example.com")
            .qrSecretHash("secret")
            .status(Ticket.Status.VALID)
            .issuedAt(NOW.minusSeconds(500))
            .build();
    ticketStore.put(injectionTicket);
    ticketStore.put(atTicket);

    for (int i = 0; i < 503; i++) {
      ticketStore.put(
          Ticket.builder()
              .id(UUID.randomUUID())
              .orderId(UUID.randomUUID())
              .orderItemId(UUID.randomUUID())
              .eventId(EVENT_ID)
              .sessionId(SESSION_ID)
              .ticketClassName("Standard")
              .seatLabel("S-" + i)
              .customerName("Attendee " + i)
              .customerPhone("0900000000")
              .customerEmail("user" + i + "@example.com")
              .qrSecretHash("secret")
              .status(Ticket.Status.VALID)
              .issuedAt(NOW.minusSeconds(400).plusSeconds(i))
              .build());
    }

    realWorker.processExport(exportId);

    AttendeeExport completed = exportStore.exports.get(exportId);
    String expectedKey = "attendee-exports/" + ORG_ID + "/" + EVENT_ID + "/" + exportId + ".csv";
    assertThat(completed.getStatus()).isEqualTo(AttendeeExport.Status.COMPLETED);
    assertThat(completed.getFileKey()).isEqualTo(expectedKey);
    assertThat(completed.getRowCount()).isEqualTo(505);
    assertThat(completed.getCompletedAt()).isEqualTo(NOW);
    assertThat(completed.getExpiresAt()).isEqualTo(NOW.plus(Duration.ofDays(7)));

    FakeObjectStorageService.UploadedObject uploaded = storageService.objects.get(expectedKey);
    assertThat(uploaded).isNotNull();
    assertThat(uploaded.contentType()).isEqualTo("text/csv; charset=utf-8");
    assertThat(uploaded.size()).isEqualTo(uploaded.bytes().length);

    String csv = new String(uploaded.bytes(), StandardCharsets.UTF_8);
    assertThat(csv).startsWith("\uFEFF");
    String[] lines = csv.substring(1).split("\r\n");
    assertThat(lines).hasSize(506);
    assertThat(lines[0])
        .isEqualTo(
            "ticket_id,order_id,session_id,customer_name,customer_phone,"
                + "customer_email,ticket_class,seat_label,status,checked_in_at");
    assertThat(lines[1])
        .contains("\"'=cmd|'/C calc'!A0\"")
        .contains("\"090****567\"")
        .contains("\"'-e***@example.com\"")
        .contains("\"'+VIP, \"\"Gold\"\"\"")
        .contains("\"' \t=SUM(A1)\"");
    assertThat(lines[2]).contains("\"'@EarlyBird\"");
    assertThat(ticketStore.batchCallCount).isEqualTo(2);
  }

  @Test
  void getExportReturnsNullDownloadUrlWithoutCallingStorageWhenExpired() {
    UUID exportId = UUID.randomUUID();
    String fileKey = "attendee-exports/" + ORG_ID + "/" + EVENT_ID + "/" + exportId + ".csv";
    exportStore.exports.put(
        exportId,
        AttendeeExport.builder()
            .id(exportId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .requestedBy(ACCOUNT_ID)
            .status(AttendeeExport.Status.COMPLETED)
            .fileKey(fileKey)
            .fileName("attendees-expired.csv")
            .rowCount(10)
            .createdAt(NOW.minus(Duration.ofDays(8)))
            .completedAt(NOW.minus(Duration.ofDays(8)))
            .expiresAt(NOW.minusSeconds(1))
            .build());

    AttendeeExportResponse response = service.getExport(ORG_ID, ACCOUNT_ID, EVENT_ID, exportId);

    assertThat(response.status()).isEqualTo(AttendeeExport.Status.COMPLETED);
    assertThat(response.downloadUrl()).isNull();
    assertThat(storageService.lastPresignedKey).isNull();
  }

  @Test
  void workerMarksJobFailedWithSanitizedMessageWhenMinioUploadThrows() {
    UUID exportId = UUID.randomUUID();
    exportStore.exports.put(
        exportId,
        AttendeeExport.builder()
            .id(exportId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .requestedBy(ACCOUNT_ID)
            .status(AttendeeExport.Status.PENDING)
            .filtersJson(new AttendeeExportFilters(null, null, null, null))
            .fileName("attendees.csv")
            .createdAt(NOW)
            .build());
    storageService.uploadFailure =
        new ObjectStorageException(
            "MinIO bucket secret-bucket-name error: " + "x".repeat(600),
            new IOException("upload failed"));

    realWorker.processExport(exportId);

    AttendeeExport failed = exportStore.exports.get(exportId);
    assertThat(failed.getStatus()).isEqualTo(AttendeeExport.Status.FAILED);
    assertThat(failed.getErrorMessage())
        .isEqualTo(AttendeeExportWorker.STORAGE_UNAVAILABLE_MESSAGE);
    assertThat(failed.getCompletedAt()).isEqualTo(NOW);
  }

  @Test
  void workerMarksJobFailedWithGenericMessageOnUnexpectedFailure() {
    UUID exportId = UUID.randomUUID();
    exportStore.exports.put(
        exportId,
        AttendeeExport.builder()
            .id(exportId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .requestedBy(ACCOUNT_ID)
            .status(AttendeeExport.Status.PENDING)
            .filtersJson(new AttendeeExportFilters(null, null, null, null))
            .fileName("attendees.csv")
            .createdAt(NOW)
            .build());
    ticketStore.queryFailure =
        new IllegalStateException("ERROR: relation tickets failed on /var/lib/postgresql");

    realWorker.processExport(exportId);

    AttendeeExport failed = exportStore.exports.get(exportId);
    assertThat(failed.getStatus()).isEqualTo(AttendeeExport.Status.FAILED);
    assertThat(failed.getErrorMessage()).isEqualTo(AttendeeExportWorker.EXPORT_FAILED_MESSAGE);
    assertThat(failed.getCompletedAt()).isEqualTo(NOW);
  }

  @Test
  void workerAppliesPersistedFiltersWhenWritingCsv() {
    UUID otherSessionId = UUID.fromString("77777777-7777-4777-8777-777777777777");
    UUID exportId = UUID.randomUUID();
    exportStore.exports.put(
        exportId,
        AttendeeExport.builder()
            .id(exportId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .requestedBy(ACCOUNT_ID)
            .sessionId(SESSION_ID)
            .status(AttendeeExport.Status.PENDING)
            .filtersJson(
                new AttendeeExportFilters(SESSION_ID, "VIP", Ticket.Status.CHECKED_IN, "An"))
            .fileName("attendees-filtered.csv")
            .createdAt(NOW)
            .build());

    Ticket matchingTicket =
        Ticket.builder()
            .id(UUID.fromString("00000000-0000-4000-8000-000000000101"))
            .orderId(UUID.fromString("10000000-0000-4000-8000-000000000101"))
            .orderItemId(UUID.randomUUID())
            .eventId(EVENT_ID)
            .sessionId(SESSION_ID)
            .ticketClassName("VIP")
            .seatLabel("A1")
            .customerName("Nguyen Van An")
            .customerPhone("0901234567")
            .customerEmail("an@example.com")
            .qrSecretHash("secret")
            .status(Ticket.Status.CHECKED_IN)
            .issuedAt(NOW.minusSeconds(300))
            .checkedInAt(NOW.minusSeconds(30))
            .build();
    Ticket wrongSession =
        Ticket.builder()
            .id(UUID.fromString("00000000-0000-4000-8000-000000000102"))
            .orderId(UUID.fromString("10000000-0000-4000-8000-000000000102"))
            .orderItemId(UUID.randomUUID())
            .eventId(EVENT_ID)
            .sessionId(otherSessionId)
            .ticketClassName("VIP")
            .seatLabel("A2")
            .customerName("Nguyen Van An")
            .customerPhone("0901234568")
            .customerEmail("an2@example.com")
            .qrSecretHash("secret")
            .status(Ticket.Status.CHECKED_IN)
            .issuedAt(NOW.minusSeconds(200))
            .build();
    Ticket wrongStatus =
        Ticket.builder()
            .id(UUID.fromString("00000000-0000-4000-8000-000000000103"))
            .orderId(UUID.fromString("10000000-0000-4000-8000-000000000103"))
            .orderItemId(UUID.randomUUID())
            .eventId(EVENT_ID)
            .sessionId(SESSION_ID)
            .ticketClassName("VIP")
            .seatLabel("A3")
            .customerName("Nguyen Van An")
            .customerPhone("0901234569")
            .customerEmail("an3@example.com")
            .qrSecretHash("secret")
            .status(Ticket.Status.VALID)
            .issuedAt(NOW.minusSeconds(100))
            .build();
    Ticket wrongClass =
        Ticket.builder()
            .id(UUID.fromString("00000000-0000-4000-8000-000000000104"))
            .orderId(UUID.fromString("10000000-0000-4000-8000-000000000104"))
            .orderItemId(UUID.randomUUID())
            .eventId(EVENT_ID)
            .sessionId(SESSION_ID)
            .ticketClassName("GA")
            .seatLabel("G1")
            .customerName("Nguyen Van An")
            .customerPhone("0901234560")
            .customerEmail("an4@example.com")
            .qrSecretHash("secret")
            .status(Ticket.Status.CHECKED_IN)
            .issuedAt(NOW.minusSeconds(50))
            .build();
    ticketStore.put(matchingTicket);
    ticketStore.put(wrongSession);
    ticketStore.put(wrongStatus);
    ticketStore.put(wrongClass);

    realWorker.processExport(exportId);

    AttendeeExport completed = exportStore.exports.get(exportId);
    assertThat(completed.getStatus()).isEqualTo(AttendeeExport.Status.COMPLETED);
    assertThat(completed.getRowCount()).isEqualTo(1);

    String expectedKey = "attendee-exports/" + ORG_ID + "/" + EVENT_ID + "/" + exportId + ".csv";
    String csv =
        new String(storageService.objects.get(expectedKey).bytes(), StandardCharsets.UTF_8);
    String[] lines = csv.substring(1).split("\r\n");
    assertThat(lines).hasSize(2);
    assertThat(lines[1]).contains(matchingTicket.getId().toString());
    assertThat(csv)
        .doesNotContain(wrongSession.getId().toString())
        .doesNotContain(wrongStatus.getId().toString())
        .doesNotContain(wrongClass.getId().toString());
  }

  @Test
  void createExportMarksJobFailedAndThrowsRateLimitWhenQueueIsFull() {
    recordingWorker.rejectFailure = new TaskRejectedException("queue capacity exceeded");

    assertThatThrownBy(
            () ->
                service.createExport(
                    ORG_ID,
                    ACCOUNT_ID,
                    EVENT_ID,
                    new CreateAttendeeExportRequest(null, null, null, null)))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.RATE_LIMIT_EXCEEDED);

    assertThat(exportStore.exports).hasSize(1);
    AttendeeExport saved = exportStore.exports.values().iterator().next();
    assertThat(saved.getStatus()).isEqualTo(AttendeeExport.Status.FAILED);
    assertThat(saved.getErrorMessage()).isEqualTo(AttendeeExportServiceImpl.QUEUE_FULL_MESSAGE);
    assertThat(saved.getCompletedAt()).isEqualTo(NOW);
  }

  @Test
  void getExportReturnsNullDownloadUrlWithoutCallingStorageForPendingAndFailedJobs() {
    UUID pendingId = UUID.randomUUID();
    exportStore.exports.put(
        pendingId,
        AttendeeExport.builder()
            .id(pendingId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .requestedBy(ACCOUNT_ID)
            .status(AttendeeExport.Status.PENDING)
            .fileName("pending.csv")
            .createdAt(NOW)
            .build());
    UUID failedId = UUID.randomUUID();
    exportStore.exports.put(
        failedId,
        AttendeeExport.builder()
            .id(failedId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .requestedBy(ACCOUNT_ID)
            .status(AttendeeExport.Status.FAILED)
            .fileName("failed.csv")
            .errorMessage("Attendee export failed")
            .createdAt(NOW)
            .completedAt(NOW)
            .build());

    AttendeeExportResponse pendingResponse =
        service.getExport(ORG_ID, ACCOUNT_ID, EVENT_ID, pendingId);
    AttendeeExportResponse failedResponse =
        service.getExport(ORG_ID, ACCOUNT_ID, EVENT_ID, failedId);

    assertThat(pendingResponse.status()).isEqualTo(AttendeeExport.Status.PENDING);
    assertThat(pendingResponse.downloadUrl()).isNull();
    assertThat(failedResponse.status()).isEqualTo(AttendeeExport.Status.FAILED);
    assertThat(failedResponse.downloadUrl()).isNull();
    assertThat(failedResponse.errorMessage()).isEqualTo("Attendee export failed");
    assertThat(storageService.lastPresignedKey).isNull();
  }

  @Test
  void persistenceServiceTruncatesErrorMessageToMaxLength() {
    UUID exportId = UUID.randomUUID();
    exportStore.exports.put(
        exportId,
        AttendeeExport.builder()
            .id(exportId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .requestedBy(ACCOUNT_ID)
            .status(AttendeeExport.Status.PROCESSING)
            .createdAt(NOW)
            .build());

    persistenceService.markFailed(exportId, "x".repeat(600), NOW);

    AttendeeExport failed = exportStore.exports.get(exportId);
    assertThat(failed.getStatus()).isEqualTo(AttendeeExport.Status.FAILED);
    assertThat(failed.getErrorMessage()).hasSize(500);
  }

  @Test
  void getExportGeneratesPresignedUrlWhenCompletedAndBlocksCrossEventOrCrossOrgAccess() {
    UUID exportId = UUID.randomUUID();
    String fileKey = "attendee-exports/" + ORG_ID + "/" + EVENT_ID + "/" + exportId + ".csv";
    exportStore.exports.put(
        exportId,
        AttendeeExport.builder()
            .id(exportId)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .requestedBy(ACCOUNT_ID)
            .status(AttendeeExport.Status.COMPLETED)
            .fileKey(fileKey)
            .fileName("attendees.csv")
            .rowCount(10)
            .createdAt(NOW.minusSeconds(30))
            .completedAt(NOW)
            .expiresAt(NOW.plus(Duration.ofDays(7)))
            .build());
    storageService.presignedUrl = "https://minio.local/presigned-download";

    AttendeeExportResponse ok = service.getExport(ORG_ID, ACCOUNT_ID, EVENT_ID, exportId);
    assertThat(ok.status()).isEqualTo(AttendeeExport.Status.COMPLETED);
    assertThat(ok.downloadUrl()).isEqualTo("https://minio.local/presigned-download");
    assertThat(storageService.lastPresignedKey).isEqualTo(fileKey);
    assertThat(storageService.presignedExpiryPassed).isNull();

    catalogPort.events.put(
        OTHER_EVENT_ID, new CheckinEventSessionsInfo(OTHER_EVENT_ID, ORG_ID, List.of()));
    assertThatThrownBy(() -> service.getExport(ORG_ID, ACCOUNT_ID, OTHER_EVENT_ID, exportId))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.TICKET_EXPORT_NOT_FOUND);

    catalogPort.events.put(
        EVENT_ID, new CheckinEventSessionsInfo(EVENT_ID, OTHER_ORG_ID, List.of()));
    accessPort.accessByKey.put(
        key(OTHER_ORG_ID, ACCOUNT_ID), new OrganizationAccess(UserRole.ORG_MANAGER, Set.of()));
    assertThatThrownBy(() -> service.getExport(OTHER_ORG_ID, ACCOUNT_ID, EVENT_ID, exportId))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.TICKET_EXPORT_NOT_FOUND);

    catalogPort.events.put(EVENT_ID, new CheckinEventSessionsInfo(EVENT_ID, ORG_ID, List.of()));
    storageService.presignFailure =
        new ObjectStorageException("MinIO unreachable", new IOException("connect timeout"));
    assertThatThrownBy(() -> service.getExport(ORG_ID, ACCOUNT_ID, EVENT_ID, exportId))
        .isInstanceOf(TicketException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.TICKET_EXPORT_STORAGE_UNAVAILABLE);
  }

  private static String key(UUID orgId, UUID accountId) {
    return orgId + ":" + accountId;
  }

  private static ObjectProvider<ObjectStorageService> providerOf(ObjectStorageService instance) {
    return new ObjectProvider<>() {
      @Override
      public ObjectStorageService getObject(Object... args) throws BeansException {
        return getObject();
      }

      @Override
      public ObjectStorageService getIfAvailable() throws BeansException {
        return instance;
      }

      @Override
      public ObjectStorageService getIfUnique() throws BeansException {
        return instance;
      }

      @Override
      public ObjectStorageService getObject() throws BeansException {
        if (instance == null) {
          throw new IllegalStateException("No ObjectStorageService bean available");
        }
        return instance;
      }
    };
  }

  private static final class RecordingExportWorker extends AttendeeExportWorker {
    private final List<UUID> triggeredExportIds = new ArrayList<>();
    private RuntimeException rejectFailure;

    private RecordingExportWorker(
        AttendeeExportPersistenceService persistenceService,
        TicketRepository ticketRepository,
        ObjectProvider<ObjectStorageService> objectStorageProvider,
        Clock clock) {
      super(persistenceService, ticketRepository, objectStorageProvider, clock);
    }

    @Override
    public void processExport(UUID exportId) {
      if (rejectFailure != null) {
        throw rejectFailure;
      }
      triggeredExportIds.add(exportId);
    }
  }

  private static final class FakeOrganizationAccessPort implements OrganizationAccessPort {
    private final Map<String, OrganizationAccess> accessByKey = new HashMap<>();

    @Override
    public OrganizationAccess resolveAccess(UUID organizationId, UUID accountId) {
      OrganizationAccess access = accessByKey.get(key(organizationId, accountId));
      if (access == null) {
        throw new TicketException(ErrorCode.FORBIDDEN);
      }
      return access;
    }
  }

  private static final class FakeCatalogPort implements CheckinEventCatalogPort {
    private final Map<UUID, CheckinEventSessionsInfo> events = new HashMap<>();

    @Override
    public SessionSchedule getSession(UUID sessionId) {
      throw new UnsupportedOperationException();
    }

    @Override
    public List<CheckinEventSummaryInfo> listCheckinEvents(
        Collection<UUID> organizationIds, Collection<UUID> eventIds) {
      throw new UnsupportedOperationException();
    }

    @Override
    public Optional<CheckinEventSessionsInfo> findSessionsByEvent(UUID eventId) {
      return Optional.ofNullable(events.get(eventId));
    }
  }

  private static final class FakeTicketStore {
    private final Map<UUID, Ticket> tickets = new LinkedHashMap<>();
    private RuntimeException queryFailure;
    private int batchCallCount;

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
      if ("findAttendeesBatch".equals(name)) {
        batchCallCount++;
        if (queryFailure != null) {
          throw queryFailure;
        }
        UUID eventId = (UUID) args[0];
        UUID sessionId = (UUID) args[1];
        String ticketClass = (String) args[2];
        Ticket.Status status = (Ticket.Status) args[3];
        String query = (String) args[4];
        Instant afterIssuedAt = (Instant) args[5];
        UUID afterId = (UUID) args[6];
        int limit = (Integer) args[7];
        Comparator<Ticket> order =
            Comparator.comparing(
                    Ticket::getIssuedAt, Comparator.nullsLast(Comparator.naturalOrder()))
                .thenComparing(Ticket::getId);
        return tickets.values().stream()
            .filter(t -> t.getEventId().equals(eventId))
            .filter(t -> sessionId == null || t.getSessionId().equals(sessionId))
            .filter(
                t ->
                    ticketClass == null
                        || ticketClass.isBlank()
                        || ticketClass.equals(t.getTicketClassName()))
            .filter(t -> status == null || t.getStatus() == status)
            .filter(t -> matchesQuery(t, query))
            .filter(t -> afterCursor(t, afterIssuedAt, afterId))
            .sorted(order)
            .limit(limit)
            .toList();
      }
      throw new UnsupportedOperationException("Unexpected TicketRepository call: " + name);
    }

    private static boolean afterCursor(Ticket ticket, Instant afterIssuedAt, UUID afterId) {
      if (afterId == null) {
        return true;
      }
      if (afterIssuedAt == null) {
        return ticket.getIssuedAt() == null && ticket.getId().compareTo(afterId) > 0;
      }
      if (ticket.getIssuedAt() == null) {
        return true;
      }
      int cmp = ticket.getIssuedAt().compareTo(afterIssuedAt);
      return cmp > 0 || (cmp == 0 && ticket.getId().compareTo(afterId) > 0);
    }

    private static boolean matchesQuery(Ticket t, String query) {
      if (query == null || query.isBlank()) {
        return true;
      }
      String needle = query.trim().toLowerCase(Locale.ROOT);
      return contains(t.getCustomerName(), needle)
          || contains(t.getCustomerPhone(), needle)
          || contains(t.getCustomerEmail(), needle)
          || contains(t.getSeatLabel(), needle)
          || contains(t.getOrderId().toString(), needle);
    }

    private static boolean contains(String value, String needle) {
      return value != null && value.toLowerCase(Locale.ROOT).contains(needle);
    }
  }

  private static final class FakeExportStore {
    private final Map<UUID, AttendeeExport> exports = new LinkedHashMap<>();

    private AttendeeExportRepository proxy() {
      return (AttendeeExportRepository)
          Proxy.newProxyInstance(
              AttendeeExportRepository.class.getClassLoader(),
              new Class<?>[] {AttendeeExportRepository.class},
              (proxy, method, args) -> handle(method.getName(), args));
    }

    private Object handle(String name, Object[] args) {
      return switch (name) {
        case "save" -> {
          AttendeeExport export = (AttendeeExport) args[0];
          exports.put(export.getId(), export);
          yield export;
        }
        case "findById" -> Optional.ofNullable(exports.get((UUID) args[0]));
        case "findByIdAndEventIdAndOrgId" -> {
          UUID id = (UUID) args[0];
          UUID eventId = (UUID) args[1];
          UUID orgId = (UUID) args[2];
          AttendeeExport found = exports.get(id);
          if (found != null
              && found.getEventId().equals(eventId)
              && found.getOrgId().equals(orgId)) {
            yield Optional.of(found);
          }
          yield Optional.empty();
        }
        default ->
            throw new UnsupportedOperationException(
                "Unexpected AttendeeExportRepository call: " + name);
      };
    }
  }

  private static final class FakeObjectStorageService implements ObjectStorageService {
    private record UploadedObject(byte[] bytes, long size, String contentType) {}

    private final Map<String, UploadedObject> objects = new HashMap<>();
    private RuntimeException uploadFailure;
    private RuntimeException presignFailure;
    private String presignedUrl = "https://minio.local/default";
    private String lastPresignedKey;
    private Duration presignedExpiryPassed = Duration.ofMinutes(1);

    @Override
    public void upload(String objectKey, InputStream inputStream, long size, String contentType) {
      if (uploadFailure != null) {
        throw uploadFailure;
      }
      try {
        objects.put(objectKey, new UploadedObject(inputStream.readAllBytes(), size, contentType));
      } catch (IOException ex) {
        throw new IllegalStateException(ex);
      }
    }

    @Override
    public InputStream download(String objectKey) {
      throw new UnsupportedOperationException();
    }

    @Override
    public void delete(String objectKey) {
      throw new UnsupportedOperationException();
    }

    @Override
    public boolean exists(String objectKey) {
      return objects.containsKey(objectKey);
    }

    @Override
    public String createPresignedDownloadUrl(String objectKey, Duration expiry) {
      if (presignFailure != null) {
        throw presignFailure;
      }
      lastPresignedKey = objectKey;
      presignedExpiryPassed = expiry;
      return presignedUrl;
    }

    @Override
    public String createPresignedUploadUrl(String objectKey, Duration expiry) {
      throw new UnsupportedOperationException();
    }
  }
}
