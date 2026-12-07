package com.tickeasy.analytics.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.analytics.event.producer.SettlementOutboxPublisher;
import com.tickeasy.analytics.grpc.BookingSettlementEligibilityPort;
import com.tickeasy.analytics.grpc.CatalogRefundCheckPort;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementDetailResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementExportResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementHoldResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementNoteResponse;
import com.tickeasy.analytics.model.dto.settlement.AdminSettlementPayoutResponse;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementExportRequest;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementHoldRequest;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementNoteRequest;
import com.tickeasy.analytics.model.dto.settlement.CreateSettlementPayoutRequest;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.model.entity.SettlementApprovalRevocation;
import com.tickeasy.analytics.model.entity.SettlementExport;
import com.tickeasy.analytics.model.entity.SettlementHold;
import com.tickeasy.analytics.model.entity.SettlementNote;
import com.tickeasy.analytics.model.entity.SettlementPayout;
import com.tickeasy.analytics.repository.OrganizerDebtPaymentRepository;
import com.tickeasy.analytics.repository.OrganizerDebtRepository;
import com.tickeasy.analytics.repository.SettlementApprovalRevocationRepository;
import com.tickeasy.analytics.repository.SettlementExportRepository;
import com.tickeasy.analytics.repository.SettlementFinancialFactRepository;
import com.tickeasy.analytics.repository.SettlementHoldRepository;
import com.tickeasy.analytics.repository.SettlementLineRepository;
import com.tickeasy.analytics.repository.SettlementNoteRepository;
import com.tickeasy.analytics.repository.SettlementPayoutRepository;
import com.tickeasy.analytics.repository.SettlementRepository;
import com.tickeasy.analytics.service.support.AdminDebtMapper;
import com.tickeasy.analytics.service.support.AdminSettlementMapper;
import com.tickeasy.analytics.storage.ProofUrlResolver;
import com.tickeasy.analytics.storage.SettlementExportStorage;
import com.tickeasy.analytics.storage.TransferProofStorage;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.common.storage.ObjectStorageException;
import com.tickeasy.common.storage.ObjectStorageService;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Path;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.hibernate.query.criteria.HibernateCriteriaBuilder;
import org.hibernate.query.criteria.JpaCoalesce;
import org.hibernate.query.criteria.JpaExpression;
import org.hibernate.query.criteria.JpaFunction;
import org.hibernate.query.criteria.JpaPath;
import org.hibernate.query.criteria.JpaPredicate;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

class AdminSettlementServiceImplTest {

  private static final UUID SETTLEMENT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID EVENT_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID ORG_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID ADMIN_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final Instant FIXED_NOW = Instant.parse("2026-11-28T10:00:00Z");

  private SettlementRepository settlementRepository;
  private SettlementFinancialFactRepository factRepository;
  private SettlementLineRepository lineRepository;
  private SettlementHoldRepository holdRepository;
  private SettlementPayoutRepository payoutRepository;
  private SettlementApprovalRevocationRepository revocationRepository;
  private SettlementNoteRepository noteRepository;
  private SettlementExportRepository exportRepository;
  private OrganizerDebtRepository debtRepository;
  private OrganizerDebtPaymentRepository debtPaymentRepository;
  private BookingSettlementEligibilityPort bookingEligibilityPort;
  private CatalogRefundCheckPort catalogRefundCheckPort;
  private List<OutboxMessage> outboxMessages;
  private FakeObjectStorage objectStorage;
  private AdminSettlementServiceImpl service;

  @BeforeEach
  void setUp() {
    settlementRepository = mock(SettlementRepository.class);
    factRepository = mock(SettlementFinancialFactRepository.class);
    lineRepository = mock(SettlementLineRepository.class);
    holdRepository = mock(SettlementHoldRepository.class);
    payoutRepository = mock(SettlementPayoutRepository.class);
    revocationRepository = mock(SettlementApprovalRevocationRepository.class);
    noteRepository = mock(SettlementNoteRepository.class);
    exportRepository = mock(SettlementExportRepository.class);
    debtRepository = mock(OrganizerDebtRepository.class);
    debtPaymentRepository = mock(OrganizerDebtPaymentRepository.class);
    bookingEligibilityPort = mock(BookingSettlementEligibilityPort.class);
    catalogRefundCheckPort = mock(CatalogRefundCheckPort.class);
    outboxMessages = new ArrayList<>();
    OutboxWriter outboxWriter =
        message -> {
          outboxMessages.add(message);
          return UUID.randomUUID();
        };
    Clock clock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);
    objectStorage = new FakeObjectStorage();
    StaticListableBeanFactory beanFactory = new StaticListableBeanFactory();
    beanFactory.addBean("objectStorageService", objectStorage);
    ObjectProvider<ObjectStorageService> storageProvider =
        beanFactory.getBeanProvider(ObjectStorageService.class);

    SettlementOutboxPublisher outboxPublisher = new SettlementOutboxPublisher(outboxWriter, clock);
    SettlementExportStorage exportStorage =
        new SettlementExportStorage(storageProvider, Duration.ofMinutes(15));
    ProofUrlResolver proofUrlResolver =
        new ProofUrlResolver(storageProvider, Duration.ofMinutes(15));

    service =
        new AdminSettlementServiceImpl(
            settlementRepository,
            factRepository,
            lineRepository,
            holdRepository,
            payoutRepository,
            revocationRepository,
            noteRepository,
            exportRepository,
            debtRepository,
            debtPaymentRepository,
            bookingEligibilityPort,
            catalogRefundCheckPort,
            outboxPublisher,
            exportStorage,
            new TransferProofStorage(storageProvider),
            new AdminSettlementMapper(proofUrlResolver),
            new AdminDebtMapper(proofUrlResolver),
            immediateTransactionTemplate(),
            clock);
  }

  @Test
  void approveSucceedsWhenEligibleAndNoActiveHolds() {
    Settlement settlement = calculatedSettlement();
    when(settlementRepository.findById(SETTLEMENT_ID)).thenReturn(Optional.of(settlement));
    when(settlementRepository.findByIdForUpdate(SETTLEMENT_ID)).thenReturn(Optional.of(settlement));
    when(bookingEligibilityPort.checkEventSettlementEligibility(EVENT_ID))
        .thenReturn(
            new BookingSettlementEligibilityPort.EligibilityResult(true, false, false, 0, 0));
    when(catalogRefundCheckPort.checkPendingRefundRequests(EVENT_ID))
        .thenReturn(new CatalogRefundCheckPort.PendingRefundStatus(false, 0));
    when(holdRepository.existsBySettlementIdAndStatus(SETTLEMENT_ID, SettlementHold.Status.ACTIVE))
        .thenReturn(false);
    when(settlementRepository.save(any(Settlement.class))).thenAnswer(inv -> inv.getArgument(0));
    when(payoutRepository.sumAmountBySettlementId(SETTLEMENT_ID)).thenReturn(0L);
    when(debtRepository.findBySettlementId(SETTLEMENT_ID)).thenReturn(Optional.empty());

    AdminSettlementDetailResponse response = service.approve(SETTLEMENT_ID, ADMIN_ID);

    assertThat(response.status()).isEqualTo("APPROVED");
    assertThat(response.approvedBy()).isEqualTo(ADMIN_ID);
    assertThat(response.approvedAt()).isEqualTo(FIXED_NOW);
    assertThat(outboxMessages)
        .extracting(OutboxMessage::eventType)
        .containsExactly("SETTLEMENT_APPROVED");
    @SuppressWarnings("unchecked")
    Map<String, Object> approvedPayload = (Map<String, Object>) outboxMessages.get(0).payload();
    assertThat(approvedPayload)
        .containsEntry("settlementId", SETTLEMENT_ID)
        .containsEntry("catalogEventId", EVENT_ID)
        .containsEntry("orgId", ORG_ID)
        .containsEntry("payoutAmount", 900_000L)
        .containsEntry("debtAmount", 0L)
        .containsEntry("currency", "VND")
        .containsEntry("approvedBy", ADMIN_ID)
        .containsEntry("approvedAt", FIXED_NOW);
  }

  @Test
  void approveRejectsPendingRefundsOrActiveHoldOrWrongStatus() {
    Settlement calculated = calculatedSettlement();
    when(settlementRepository.findById(SETTLEMENT_ID)).thenReturn(Optional.of(calculated));
    when(bookingEligibilityPort.checkEventSettlementEligibility(EVENT_ID))
        .thenReturn(
            new BookingSettlementEligibilityPort.EligibilityResult(false, false, true, 0, 1));
    when(catalogRefundCheckPort.checkPendingRefundRequests(EVENT_ID))
        .thenReturn(new CatalogRefundCheckPort.PendingRefundStatus(false, 0));

    assertThatThrownBy(() -> service.approve(SETTLEMENT_ID, ADMIN_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_SETTLEMENT_HAS_PENDING_REFUNDS);

    when(bookingEligibilityPort.checkEventSettlementEligibility(EVENT_ID))
        .thenReturn(
            new BookingSettlementEligibilityPort.EligibilityResult(true, false, false, 0, 0));
    when(catalogRefundCheckPort.checkPendingRefundRequests(EVENT_ID))
        .thenReturn(new CatalogRefundCheckPort.PendingRefundStatus(true, 1));

    assertThatThrownBy(() -> service.approve(SETTLEMENT_ID, ADMIN_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_SETTLEMENT_HAS_PENDING_REFUNDS);

    when(catalogRefundCheckPort.checkPendingRefundRequests(EVENT_ID))
        .thenReturn(new CatalogRefundCheckPort.PendingRefundStatus(false, 0));
    when(settlementRepository.findByIdForUpdate(SETTLEMENT_ID)).thenReturn(Optional.of(calculated));
    when(holdRepository.existsBySettlementIdAndStatus(SETTLEMENT_ID, SettlementHold.Status.ACTIVE))
        .thenReturn(true);

    assertThatThrownBy(() -> service.approve(SETTLEMENT_ID, ADMIN_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_SETTLEMENT_NOT_APPROVABLE);

    when(holdRepository.existsBySettlementIdAndStatus(SETTLEMENT_ID, SettlementHold.Status.ACTIVE))
        .thenReturn(false);
    when(factRepository.existsByEventIdAndCreatedAtAfter(EVENT_ID, calculated.getCalculatedAt()))
        .thenReturn(true);

    assertThatThrownBy(() -> service.approve(SETTLEMENT_ID, ADMIN_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_SETTLEMENT_NOT_APPROVABLE);

    Settlement onHold = calculatedSettlement();
    onHold.setStatus(Settlement.Status.ON_HOLD);
    when(settlementRepository.findById(SETTLEMENT_ID)).thenReturn(Optional.of(onHold));

    assertThatThrownBy(() -> service.approve(SETTLEMENT_ID, ADMIN_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_SETTLEMENT_NOT_APPROVABLE);
  }

  @Test
  void addHoldRevokesApprovedAndRejectsPaidOut() {
    Settlement approved = calculatedSettlement();
    approved.setStatus(Settlement.Status.APPROVED);
    approved.setApprovedBy(ADMIN_ID);
    approved.setFinalizedAt(FIXED_NOW.minusSeconds(600));
    when(settlementRepository.findByIdForUpdate(SETTLEMENT_ID)).thenReturn(Optional.of(approved));
    when(payoutRepository.sumAmountBySettlementId(SETTLEMENT_ID)).thenReturn(0L);
    when(holdRepository.findByReasonTypeAndReferenceId(any(), any())).thenReturn(Optional.empty());
    when(holdRepository.save(any(SettlementHold.class)))
        .thenAnswer(
            inv -> {
              SettlementHold h = inv.getArgument(0);
              h.setId(UUID.randomUUID());
              return h;
            });
    when(settlementRepository.save(any(Settlement.class))).thenAnswer(inv -> inv.getArgument(0));

    AdminSettlementHoldResponse hold =
        service.addHold(
            SETTLEMENT_ID,
            ADMIN_ID,
            new CreateSettlementHoldRequest(
                SettlementHold.ReasonType.MANUAL_REVIEW, null, "Audit check"));

    assertThat(hold.status()).isEqualTo("ACTIVE");
    assertThat(approved.getStatus()).isEqualTo(Settlement.Status.ON_HOLD);
    assertThat(approved.getApprovedBy()).isNull();
    assertThat(approved.getFinalizedAt()).isNull();
    ArgumentCaptor<SettlementApprovalRevocation> revocationCaptor =
        ArgumentCaptor.forClass(SettlementApprovalRevocation.class);
    verify(revocationRepository).save(revocationCaptor.capture());
    SettlementApprovalRevocation revocation = revocationCaptor.getValue();
    assertThat(revocation.getSettlementId()).isEqualTo(SETTLEMENT_ID);
    assertThat(revocation.getApprovedBy()).isEqualTo(ADMIN_ID);
    assertThat(revocation.getApprovedAt()).isEqualTo(FIXED_NOW.minusSeconds(600));
    assertThat(revocation.getRevokedAt()).isEqualTo(FIXED_NOW);
    assertThat(revocation.getRevokeReason()).isEqualTo("ADMIN_HOLD_MANUAL_REVIEW");

    String longNote = "A".repeat(320);
    Settlement calculatedForLongNote = calculatedSettlement();
    when(settlementRepository.findByIdForUpdate(SETTLEMENT_ID))
        .thenReturn(Optional.of(calculatedForLongNote));
    AdminSettlementHoldResponse longNoteHold =
        service.addHold(
            SETTLEMENT_ID,
            ADMIN_ID,
            new CreateSettlementHoldRequest(SettlementHold.ReasonType.DISPUTE, null, longNote));
    assertThat(longNoteHold.note()).hasSize(320);
    assertThat(calculatedForLongNote.getOnHoldReason()).hasSize(255);

    Settlement paid = calculatedSettlement();
    paid.setStatus(Settlement.Status.PARTIALLY_PAID);
    when(settlementRepository.findByIdForUpdate(SETTLEMENT_ID)).thenReturn(Optional.of(paid));
    when(payoutRepository.sumAmountBySettlementId(SETTLEMENT_ID)).thenReturn(100_000L);

    assertThatThrownBy(
            () ->
                service.addHold(
                    SETTLEMENT_ID,
                    ADMIN_ID,
                    new CreateSettlementHoldRequest(
                        SettlementHold.ReasonType.DISPUTE, null, "Late dispute")))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_SETTLEMENT_ALREADY_PAID_OUT);
  }

  @Test
  void releaseHoldKeepsOnHoldWhileAnotherActiveAndReturnsToCalculatedWhenLastReleased() {
    UUID holdId = UUID.randomUUID();
    Settlement onHold = calculatedSettlement();
    onHold.setStatus(Settlement.Status.ON_HOLD);
    SettlementHold hold =
        SettlementHold.builder()
            .id(holdId)
            .settlementId(SETTLEMENT_ID)
            .reasonType(SettlementHold.ReasonType.MANUAL_REVIEW)
            .referenceId(UUID.randomUUID())
            .status(SettlementHold.Status.ACTIVE)
            .createdAt(FIXED_NOW.minusSeconds(100))
            .build();

    when(settlementRepository.findByIdForUpdate(SETTLEMENT_ID)).thenReturn(Optional.of(onHold));
    when(holdRepository.findByIdAndSettlementId(holdId, SETTLEMENT_ID))
        .thenReturn(Optional.of(hold));
    when(holdRepository.saveAndFlush(any(SettlementHold.class)))
        .thenAnswer(inv -> inv.getArgument(0));
    when(holdRepository.existsBySettlementIdAndStatus(SETTLEMENT_ID, SettlementHold.Status.ACTIVE))
        .thenReturn(true);

    AdminSettlementHoldResponse firstRelease = service.releaseHold(SETTLEMENT_ID, holdId);
    assertThat(firstRelease.status()).isEqualTo("RELEASED");
    assertThat(onHold.getStatus()).isEqualTo(Settlement.Status.ON_HOLD);

    hold.setStatus(SettlementHold.Status.ACTIVE);
    when(holdRepository.existsBySettlementIdAndStatus(SETTLEMENT_ID, SettlementHold.Status.ACTIVE))
        .thenReturn(false);
    when(settlementRepository.save(any(Settlement.class))).thenAnswer(inv -> inv.getArgument(0));

    AdminSettlementHoldResponse lastRelease = service.releaseHold(SETTLEMENT_ID, holdId);
    assertThat(lastRelease.status()).isEqualTo("RELEASED");
    assertThat(onHold.getStatus()).isEqualTo(Settlement.Status.CALCULATED);

    assertThatThrownBy(() -> service.releaseHold(SETTLEMENT_ID, holdId))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_SETTLEMENT_HOLD_ALREADY_RELEASED);
  }

  @Test
  void recordPayoutTransitionsPartialAndFullAndGuardsLimitsAndDuplicates() {
    Settlement approved = calculatedSettlement();
    approved.setStatus(Settlement.Status.APPROVED);
    approved.setOrgNetAmount(1_000_000L);

    when(settlementRepository.findByIdForUpdate(SETTLEMENT_ID)).thenReturn(Optional.of(approved));
    when(holdRepository.existsBySettlementIdAndStatus(SETTLEMENT_ID, SettlementHold.Status.ACTIVE))
        .thenReturn(false);
    when(payoutRepository.findByBankTransRef(any())).thenReturn(Optional.empty());
    when(payoutRepository.sumAmountBySettlementId(SETTLEMENT_ID)).thenReturn(0L);
    when(payoutRepository.saveAndFlush(any(SettlementPayout.class)))
        .thenAnswer(
            inv -> {
              SettlementPayout p = inv.getArgument(0);
              p.setId(UUID.randomUUID());
              return p;
            });
    when(settlementRepository.save(any(Settlement.class))).thenAnswer(inv -> inv.getArgument(0));

    AdminSettlementPayoutResponse first =
        service.recordPayout(
            SETTLEMENT_ID,
            ADMIN_ID,
            new CreateSettlementPayoutRequest(
                400_000L, "FT-001", "VCB", "ORG", FIXED_NOW.minusSeconds(60), "Part 1"),
            null);
    assertThat(first.amount()).isEqualTo(400_000L);
    assertThat(approved.getStatus()).isEqualTo(Settlement.Status.PARTIALLY_PAID);

    when(payoutRepository.sumAmountBySettlementId(SETTLEMENT_ID)).thenReturn(400_000L);
    AdminSettlementPayoutResponse second =
        service.recordPayout(
            SETTLEMENT_ID,
            ADMIN_ID,
            new CreateSettlementPayoutRequest(
                600_000L, "FT-002", "VCB", "ORG", FIXED_NOW.minusSeconds(30), "Part 2"),
            null);
    assertThat(second.amount()).isEqualTo(600_000L);
    assertThat(approved.getStatus()).isEqualTo(Settlement.Status.PAID);
    assertThat(outboxMessages)
        .extracting(OutboxMessage::eventType)
        .containsExactly("SETTLEMENT_PARTIALLY_PAID", "SETTLEMENT_PAID");

    approved.setStatus(Settlement.Status.PARTIALLY_PAID);
    assertThatThrownBy(
            () ->
                service.recordPayout(
                    SETTLEMENT_ID,
                    ADMIN_ID,
                    new CreateSettlementPayoutRequest(
                        700_000L, "FT-003", null, null, FIXED_NOW, null),
                    null))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_SETTLEMENT_PAYOUT_EXCEEDS_DUE);

    when(payoutRepository.saveAndFlush(any(SettlementPayout.class)))
        .thenThrow(new DataIntegrityViolationException("duplicate bank_trans_ref"));
    assertThatThrownBy(
            () ->
                service.recordPayout(
                    SETTLEMENT_ID,
                    ADMIN_ID,
                    new CreateSettlementPayoutRequest(
                        100_000L, "FT-002", null, null, FIXED_NOW, null),
                    null))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_SETTLEMENT_PAYOUT_REF_TAKEN);

    when(holdRepository.existsBySettlementIdAndStatus(SETTLEMENT_ID, SettlementHold.Status.ACTIVE))
        .thenReturn(true);
    assertThatThrownBy(
            () ->
                service.recordPayout(
                    SETTLEMENT_ID,
                    ADMIN_ID,
                    new CreateSettlementPayoutRequest(
                        100_000L, "FT-004", null, null, FIXED_NOW, null),
                    null))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_SETTLEMENT_PAYOUT_NOT_ALLOWED);
  }

  @Test
  void recordPayoutStoresProofAndRemovesItWhenThePayoutIsRejected() {
    Settlement approved = calculatedSettlement();
    approved.setStatus(Settlement.Status.APPROVED);
    approved.setOrgNetAmount(1_000_000L);
    when(settlementRepository.findByIdForUpdate(SETTLEMENT_ID)).thenReturn(Optional.of(approved));
    when(holdRepository.existsBySettlementIdAndStatus(SETTLEMENT_ID, SettlementHold.Status.ACTIVE))
        .thenReturn(false);
    when(payoutRepository.findByBankTransRef(any())).thenReturn(Optional.empty());
    when(payoutRepository.sumAmountBySettlementId(SETTLEMENT_ID)).thenReturn(0L);
    when(payoutRepository.saveAndFlush(any(SettlementPayout.class)))
        .thenAnswer(
            inv -> {
              SettlementPayout p = inv.getArgument(0);
              p.setId(UUID.randomUUID());
              return p;
            });
    when(settlementRepository.save(any(Settlement.class))).thenAnswer(inv -> inv.getArgument(0));

    AdminSettlementPayoutResponse payout =
        service.recordPayout(
            SETTLEMENT_ID,
            ADMIN_ID,
            new CreateSettlementPayoutRequest(400_000L, "FT-PROOF", null, null, FIXED_NOW, null),
            pdfFile("statement.pdf", "application/pdf"));
    assertThat(objectStorage.keys).hasSize(1);
    assertThat(payout.proofFileKey())
        .isEqualTo(objectStorage.keys.get(0))
        .startsWith("settlement-payouts/" + SETTLEMENT_ID + "/")
        .endsWith(".pdf");
    assertThat(payout.proofUrl()).isEqualTo("https://minio.local/" + payout.proofFileKey());

    when(payoutRepository.sumAmountBySettlementId(SETTLEMENT_ID)).thenReturn(400_000L);
    assertThatThrownBy(
            () ->
                service.recordPayout(
                    SETTLEMENT_ID,
                    ADMIN_ID,
                    new CreateSettlementPayoutRequest(
                        900_000L, "FT-PROOF-2", null, null, FIXED_NOW, null),
                    pdfFile("statement.pdf", "application/pdf")))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_SETTLEMENT_PAYOUT_EXCEEDS_DUE);
    assertThat(objectStorage.keys).hasSize(2);
    assertThat(objectStorage.deletedKeys).containsExactly(objectStorage.keys.get(1));

    assertThatThrownBy(
            () ->
                service.recordPayout(
                    SETTLEMENT_ID,
                    ADMIN_ID,
                    new CreateSettlementPayoutRequest(
                        100_000L, "FT-PROOF-3", null, null, FIXED_NOW, null),
                    pdfFile("statement.png", "image/png")))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_SETTLEMENT_PAYOUT_PROOF_INVALID);
    assertThat(objectStorage.keys).hasSize(2);
  }

  private static MockMultipartFile pdfFile(String name, String contentType) {
    return new MockMultipartFile(
        "proof", name, contentType, "%PDF-1.7 proof".getBytes(StandardCharsets.US_ASCII));
  }

  @Test
  void addNoteAndCreateExportHandleSuccessAndStorageFailure() {
    when(settlementRepository.existsById(SETTLEMENT_ID)).thenReturn(true);
    when(noteRepository.save(any(SettlementNote.class)))
        .thenAnswer(
            inv -> {
              SettlementNote n = inv.getArgument(0);
              n.setId(UUID.randomUUID());
              return n;
            });

    AdminSettlementNoteResponse note =
        service.addNote(SETTLEMENT_ID, ADMIN_ID, new CreateSettlementNoteRequest("  Checked  "));
    assertThat(note.content()).isEqualTo("Checked");
    assertThat(note.authorId()).isEqualTo(ADMIN_ID);

    Settlement row = calculatedSettlement();
    when(settlementRepository.findAll(any(Specification.class), any(Sort.class)))
        .thenReturn(List.of(row));
    when(payoutRepository.sumAmountBySettlementIds(any())).thenReturn(List.of());
    when(exportRepository.save(any(SettlementExport.class))).thenAnswer(inv -> inv.getArgument(0));

    AdminSettlementExportResponse exported =
        service.createExport(ADMIN_ID, new CreateSettlementExportRequest(null, null, null, null));
    assertThat(exported.status()).isEqualTo("COMPLETED");
    assertThat(exported.rowCount()).isEqualTo(1);
    assertThat(exported.downloadUrl()).startsWith("https://minio.local/");

    objectStorage.failNextUpload = true;
    assertThatThrownBy(() -> service.createExport(ADMIN_ID, null))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_SETTLEMENT_EXPORT_UNAVAILABLE);
    verify(exportRepository, times(2)).save(any(SettlementExport.class));
  }

  @Test
  @SuppressWarnings({"unchecked", "rawtypes"})
  void buildSpecUsesSqlCastAndLikeEscapeForFreeTextAndEqualForUuid() {
    Root<Settlement> root = mock(Root.class);
    CriteriaQuery<?> query = mock(CriteriaQuery.class);
    HibernateCriteriaBuilder cb = mock(HibernateCriteriaBuilder.class);
    JpaPath idPath = mock(JpaPath.class);
    JpaPath eventIdPath = mock(JpaPath.class);
    JpaPath orgIdPath = mock(JpaPath.class);
    JpaPath reasonPath = mock(JpaPath.class);
    JpaPath notePath = mock(JpaPath.class);
    JpaPath settlementNumberPath = mock(JpaPath.class);
    JpaPath eventNameViPath = mock(JpaPath.class);
    JpaPath eventNameEnPath = mock(JpaPath.class);
    JpaPath organizerNamePath = mock(JpaPath.class);
    JpaExpression<String> castExpr = mock(JpaExpression.class);
    JpaCoalesce<String> coalesceExpr = mock(JpaCoalesce.class);
    JpaFunction<String> lowerExpr = mock(JpaFunction.class);
    JpaPredicate predicate = mock(JpaPredicate.class);

    when(root.get("id")).thenReturn((Path) idPath);
    when(root.get("eventId")).thenReturn((Path) eventIdPath);
    when(root.get("orgId")).thenReturn((Path) orgIdPath);
    when(root.get("onHoldReason")).thenReturn((Path) reasonPath);
    when(root.get("note")).thenReturn((Path) notePath);
    when(root.get("settlementNumber")).thenReturn((Path) settlementNumberPath);
    when(root.get("eventNameVi")).thenReturn((Path) eventNameViPath);
    when(root.get("eventNameEn")).thenReturn((Path) eventNameEnPath);
    when(root.get("organizerName")).thenReturn((Path) organizerNamePath);
    when(cb.cast(any(JpaExpression.class), eq(String.class))).thenReturn(castExpr);
    when(cb.coalesce(any(), anyString())).thenReturn(coalesceExpr);
    when(cb.lower(any())).thenReturn(lowerExpr);
    when(cb.like(any(), anyString(), eq('\\'))).thenReturn(predicate);
    when(cb.equal(any(), any(UUID.class))).thenReturn(predicate);
    when(cb.or(any(Predicate[].class))).thenReturn(predicate);

    Specification<Settlement> textSpec = service.buildSpec(null, null, null, "100%_test\\");
    textSpec.toPredicate(root, query, cb);
    verify(cb).cast(idPath, String.class);
    verify(cb).cast(eventIdPath, String.class);
    verify(cb).cast(orgIdPath, String.class);
    verify(idPath, never()).as(String.class);
    verify(cb, times(9)).like(lowerExpr, "%100\\%\\_test\\\\%", '\\');
    @SuppressWarnings("rawtypes")
    ArgumentCaptor<Expression> coalesceArgs = ArgumentCaptor.forClass(Expression.class);
    verify(cb, times(6)).coalesce(coalesceArgs.capture(), anyString());
    assertThat(coalesceArgs.getAllValues())
        .contains(settlementNumberPath, eventNameViPath, eventNameEnPath, organizerNamePath);

    UUID keywordUuid = UUID.randomUUID();
    Specification<Settlement> uuidSpec =
        service.buildSpec(null, null, null, keywordUuid.toString());
    uuidSpec.toPredicate(root, query, cb);
    verify(cb).equal(idPath, keywordUuid);
    verify(cb).equal(eventIdPath, keywordUuid);
    verify(cb).equal(orgIdPath, keywordUuid);
  }

  private static Settlement calculatedSettlement() {
    return Settlement.builder()
        .id(SETTLEMENT_ID)
        .eventId(EVENT_ID)
        .orgId(ORG_ID)
        .status(Settlement.Status.CALCULATED)
        .currency("VND")
        .grossAmount(1_000_000L)
        .orgNetAmount(900_000L)
        .debtAmount(0L)
        .calculatedAt(FIXED_NOW.minusSeconds(3600))
        .createdAt(FIXED_NOW.minusSeconds(3600))
        .build();
  }

  private static TransactionTemplate immediateTransactionTemplate() {
    return new TransactionTemplate(
        new PlatformTransactionManager() {
          @Override
          public TransactionStatus getTransaction(TransactionDefinition definition) {
            return new SimpleTransactionStatus();
          }

          @Override
          public void commit(TransactionStatus status) {}

          @Override
          public void rollback(TransactionStatus status) {}
        });
  }

  private static final class FakeObjectStorage implements ObjectStorageService {
    private final List<String> keys = new ArrayList<>();
    private final List<String> deletedKeys = new ArrayList<>();
    private boolean failNextUpload;

    @Override
    public void upload(String objectKey, InputStream inputStream, long size, String contentType) {
      if (failNextUpload) {
        failNextUpload = false;
        throw new ObjectStorageException("MinIO down", new RuntimeException("connection refused"));
      }
      keys.add(objectKey);
    }

    @Override
    public InputStream download(String objectKey) {
      return InputStream.nullInputStream();
    }

    @Override
    public void delete(String objectKey) {
      deletedKeys.add(objectKey);
    }

    @Override
    public boolean exists(String objectKey) {
      return true;
    }

    @Override
    public String createPresignedDownloadUrl(String objectKey, Duration expiry) {
      return "https://minio.local/" + objectKey;
    }

    @Override
    public String createPresignedUploadUrl(String objectKey, Duration expiry) {
      return "https://minio.local/" + objectKey;
    }
  }
}
