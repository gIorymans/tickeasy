package com.tickeasy.analytics.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.analytics.event.producer.SettlementOutboxPublisher;
import com.tickeasy.analytics.model.dto.debt.AdminDebtDetailResponse;
import com.tickeasy.analytics.model.dto.debt.AdminDebtPaymentResponse;
import com.tickeasy.analytics.model.dto.debt.AdminDebtSummaryResponse;
import com.tickeasy.analytics.model.dto.debt.RecordAdminDebtPaymentRequest;
import com.tickeasy.analytics.model.dto.debt.RejectDebtPaymentRequest;
import com.tickeasy.analytics.model.entity.OrganizerDebt;
import com.tickeasy.analytics.model.entity.OrganizerDebtPayment;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.organizer.storage.DebtPaymentProofStorage;
import com.tickeasy.analytics.repository.OrganizerDebtPaymentRepository;
import com.tickeasy.analytics.repository.OrganizerDebtRepository;
import com.tickeasy.analytics.repository.SettlementRepository;
import com.tickeasy.analytics.service.support.AdminDebtMapper;
import com.tickeasy.analytics.storage.DebtProofUrlResolver;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.dto.SortablePageRequest;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.common.storage.ObjectStorageService;
import java.io.InputStream;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.transaction.support.TransactionTemplate;

class AdminDebtServiceImplTest {

  private static final UUID DEBT_ID = UUID.fromString("11111111-1111-4111-8111-111111111111");
  private static final UUID SETTLEMENT_ID = UUID.fromString("22222222-2222-4222-8222-222222222222");
  private static final UUID ORG_ID = UUID.fromString("33333333-3333-4333-8333-333333333333");
  private static final UUID EVENT_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final UUID ADMIN_ID = UUID.fromString("55555555-5555-4555-8555-555555555555");
  private static final UUID PAYMENT_ID = UUID.fromString("66666666-6666-4666-8666-666666666666");
  private static final Instant FIXED_NOW = Instant.parse("2026-11-28T10:00:00Z");

  private OrganizerDebtRepository debtRepository;
  private OrganizerDebtPaymentRepository paymentRepository;
  private SettlementRepository settlementRepository;
  private InMemoryStorage objectStorage;
  private List<OutboxMessage> outboxMessages;
  private AdminDebtServiceImpl service;

  @BeforeEach
  void setUp() {
    debtRepository = mock(OrganizerDebtRepository.class);
    paymentRepository = mock(OrganizerDebtPaymentRepository.class);
    settlementRepository = mock(SettlementRepository.class);
    objectStorage = new InMemoryStorage();
    StaticListableBeanFactory beanFactory = new StaticListableBeanFactory();
    beanFactory.addBean("objectStorageService", objectStorage);
    ObjectProvider<ObjectStorageService> storageProvider =
        beanFactory.getBeanProvider(ObjectStorageService.class);

    outboxMessages = new ArrayList<>();
    OutboxWriter outboxWriter =
        message -> {
          outboxMessages.add(message);
          return UUID.randomUUID();
        };
    Clock clock = Clock.fixed(FIXED_NOW, ZoneOffset.UTC);

    service =
        new AdminDebtServiceImpl(
            debtRepository,
            paymentRepository,
            settlementRepository,
            new DebtPaymentProofStorage(storageProvider),
            new SettlementOutboxPublisher(outboxWriter, clock),
            new AdminDebtMapper(new DebtProofUrlResolver(storageProvider, Duration.ofMinutes(15))),
            immediateTransactionTemplate(),
            clock);
  }

  @Test
  void getDebtIncludesPresignedProofUrl() {
    OrganizerDebt debt = unpaidDebt(350_000L);
    OrganizerDebtPayment payment = pendingPayment(350_000L);
    when(debtRepository.findById(DEBT_ID)).thenReturn(Optional.of(debt));
    when(paymentRepository.sumAmountByDebtIdAndStatus(
            DEBT_ID, OrganizerDebtPayment.Status.VERIFIED))
        .thenReturn(0L);
    when(paymentRepository.findByDebtIdOrderByRecordedAtDesc(DEBT_ID)).thenReturn(List.of(payment));

    AdminDebtDetailResponse detail = service.get(DEBT_ID);

    assertThat(detail.remainingAmount()).isEqualTo(350_000L);
    assertThat(detail.payments()).hasSize(1);
    assertThat(detail.payments().get(0).proofUrl())
        .isEqualTo("https://minio.local/" + payment.getProofFileKey());
  }

  @Test
  void debtDetailCarriesSettlementNamesAndNumber() {
    OrganizerDebt debt = unpaidDebt(350_000L);
    Settlement settlement =
        Settlement.builder()
            .id(SETTLEMENT_ID)
            .eventId(EVENT_ID)
            .orgId(ORG_ID)
            .settlementNumber("STL-202611-0007")
            .eventNameVi("Ten su kien")
            .eventNameEn("Event name")
            .organizerName("Organizer")
            .status(Settlement.Status.CALCULATED)
            .currency("VND")
            .build();
    when(debtRepository.findById(DEBT_ID)).thenReturn(Optional.of(debt));
    when(settlementRepository.findById(SETTLEMENT_ID)).thenReturn(Optional.of(settlement));
    when(paymentRepository.sumAmountByDebtIdAndStatus(
            DEBT_ID, OrganizerDebtPayment.Status.VERIFIED))
        .thenReturn(0L);
    when(paymentRepository.findByDebtIdOrderByRecordedAtDesc(DEBT_ID)).thenReturn(List.of());

    AdminDebtDetailResponse detail = service.get(DEBT_ID);

    assertThat(detail.settlementNumber()).isEqualTo("STL-202611-0007");
    assertThat(detail.eventNameVi()).isEqualTo("Ten su kien");
    assertThat(detail.eventNameEn()).isEqualTo("Event name");
    assertThat(detail.organizerName()).isEqualTo("Organizer");
  }

  @Test
  void recordPaymentUploadsProofAndCleansUpOnDuplicateRefCollision() {
    OrganizerDebt debt = unpaidDebt(350_000L);
    when(debtRepository.findById(DEBT_ID)).thenReturn(Optional.of(debt));
    when(debtRepository.findByIdForUpdate(DEBT_ID)).thenReturn(Optional.of(debt));
    when(paymentRepository.existsByDebtIdAndStatus(
            DEBT_ID, OrganizerDebtPayment.Status.PENDING_VERIFICATION))
        .thenReturn(false);
    when(paymentRepository.sumAmountByDebtIdAndStatus(
            DEBT_ID, OrganizerDebtPayment.Status.VERIFIED))
        .thenReturn(0L);
    when(paymentRepository.existsByBankTransRef("FT-DEBT-01")).thenReturn(false);
    when(paymentRepository.saveAndFlush(any(OrganizerDebtPayment.class)))
        .thenAnswer(
            inv -> {
              OrganizerDebtPayment saved = inv.getArgument(0);
              saved.setId(PAYMENT_ID);
              return saved;
            });

    RecordAdminDebtPaymentRequest request = new RecordAdminDebtPaymentRequest();
    request.setAmount(350_000L);
    request.setBankTransRef("FT-DEBT-01");
    request.setPaidAt(FIXED_NOW.minusSeconds(120));
    request.setNote("Recorded by finance");

    MockMultipartFile proof = pngFile();
    AdminDebtPaymentResponse created = service.recordPayment(ADMIN_ID, DEBT_ID, request, proof);
    assertThat(created.status()).isEqualTo("PENDING_VERIFICATION");
    assertThat(created.proofUrl()).isNotBlank();
    assertThat(objectStorage.keys).hasSize(1);

    when(paymentRepository.saveAndFlush(any(OrganizerDebtPayment.class)))
        .thenThrow(new DataIntegrityViolationException("duplicate bank_trans_ref"));
    assertThatThrownBy(() -> service.recordPayment(ADMIN_ID, DEBT_ID, request, pngFile()))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_TAKEN);
    assertThat(objectStorage.keys).hasSize(1);
  }

  @Test
  void verifyPaymentMarksDebtPaidAndPublishesOutboxAndRejectsInvalidStates() {
    OrganizerDebt debt = unpaidDebt(350_000L);
    OrganizerDebtPayment payment = pendingPayment(350_000L);

    when(paymentRepository.findById(PAYMENT_ID)).thenReturn(Optional.of(payment));
    when(debtRepository.findByIdForUpdate(DEBT_ID)).thenReturn(Optional.of(debt));
    when(paymentRepository.findByIdForUpdate(PAYMENT_ID)).thenReturn(Optional.of(payment));
    when(paymentRepository.save(any(OrganizerDebtPayment.class)))
        .thenAnswer(inv -> inv.getArgument(0));
    when(debtRepository.save(any(OrganizerDebt.class))).thenAnswer(inv -> inv.getArgument(0));

    AdminDebtPaymentResponse verified = service.verifyPayment(ADMIN_ID, PAYMENT_ID);

    assertThat(verified.status()).isEqualTo("VERIFIED");
    assertThat(verified.verifiedBy()).isEqualTo(ADMIN_ID);
    assertThat(verified.verifiedAt()).isEqualTo(FIXED_NOW);
    assertThat(debt.getStatus()).isEqualTo(OrganizerDebt.Status.PAID);
    assertThat(debt.getSettledAt()).isEqualTo(FIXED_NOW);
    assertThat(outboxMessages)
        .extracting(OutboxMessage::eventType)
        .containsExactly("ORGANIZER_DEBT_PAID");
    @SuppressWarnings("unchecked")
    Map<String, Object> paidPayload = (Map<String, Object>) outboxMessages.get(0).payload();
    assertThat(paidPayload)
        .containsEntry("debtId", DEBT_ID)
        .containsEntry("settlementId", SETTLEMENT_ID)
        .containsEntry("paymentId", PAYMENT_ID)
        .containsEntry("orgId", ORG_ID)
        .containsEntry("catalogEventId", EVENT_ID)
        .containsEntry("amount", 350_000L)
        .containsEntry("currency", "VND")
        .containsEntry("bankTransRef", "FT-DEBT-99")
        .containsEntry("verifiedBy", ADMIN_ID)
        .containsEntry("verifiedAt", FIXED_NOW);

    assertThatThrownBy(() -> service.verifyPayment(ADMIN_ID, PAYMENT_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_DEBT_PAYMENT_NOT_PENDING);

    OrganizerDebtPayment mismatchPayment = pendingPayment(200_000L);
    OrganizerDebt stillUnpaid = unpaidDebt(350_000L);
    when(paymentRepository.findById(PAYMENT_ID)).thenReturn(Optional.of(mismatchPayment));
    when(debtRepository.findByIdForUpdate(DEBT_ID)).thenReturn(Optional.of(stillUnpaid));
    when(paymentRepository.findByIdForUpdate(PAYMENT_ID)).thenReturn(Optional.of(mismatchPayment));

    assertThatThrownBy(() -> service.verifyPayment(ADMIN_ID, PAYMENT_ID))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_DEBT_PAYMENT_AMOUNT_MISMATCH);
  }

  @Test
  void rejectPaymentRequiresReasonKeepsDebtUnpaidAndProtectsVerifiedPayment() {
    assertThatThrownBy(
            () -> service.rejectPayment(ADMIN_ID, PAYMENT_ID, new RejectDebtPaymentRequest("   ")))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_DEBT_PAYMENT_REJECT_REASON_REQUIRED);

    OrganizerDebt debt = unpaidDebt(350_000L);
    OrganizerDebtPayment payment = pendingPayment(350_000L);
    when(paymentRepository.findById(PAYMENT_ID)).thenReturn(Optional.of(payment));
    when(debtRepository.findByIdForUpdate(DEBT_ID)).thenReturn(Optional.of(debt));
    when(paymentRepository.findByIdForUpdate(PAYMENT_ID)).thenReturn(Optional.of(payment));
    when(paymentRepository.save(any(OrganizerDebtPayment.class)))
        .thenAnswer(inv -> inv.getArgument(0));

    AdminDebtPaymentResponse rejected =
        service.rejectPayment(
            ADMIN_ID, PAYMENT_ID, new RejectDebtPaymentRequest("Transfer reference not found"));

    assertThat(rejected.status()).isEqualTo("REJECTED");
    assertThat(rejected.rejectedReason()).isEqualTo("Transfer reference not found");
    assertThat(rejected.verifiedAt()).isNull();
    assertThat(debt.getStatus()).isEqualTo(OrganizerDebt.Status.UNPAID);
    assertThat(outboxMessages).isEmpty();

    payment.setStatus(OrganizerDebtPayment.Status.VERIFIED);
    assertThatThrownBy(
            () ->
                service.rejectPayment(
                    ADMIN_ID, PAYMENT_ID, new RejectDebtPaymentRequest("Too late")))
        .isInstanceOf(BusinessException.class)
        .extracting("errorCode")
        .isEqualTo(ErrorCode.ANALYTICS_DEBT_PAYMENT_NOT_PENDING);
  }

  @Test
  void debtListLoadsSettlementsInOneBatchAndMapsTheirNamesAndNumber() {
    UUID secondSettlementId = UUID.fromString("77777777-7777-4777-8777-777777777777");
    OrganizerDebt first = unpaidDebt(100_000L);
    OrganizerDebt second =
        OrganizerDebt.builder()
            .id(UUID.fromString("88888888-8888-4888-8888-888888888888"))
            .settlementId(secondSettlementId)
            .orgId(ORG_ID)
            .eventId(EVENT_ID)
            .amount(200_000L)
            .currency("VND")
            .reason(OrganizerDebt.Reason.BUYER_CANCELLATION_FEE_SHORTFALL)
            .status(OrganizerDebt.Status.UNPAID)
            .createdAt(FIXED_NOW.minusSeconds(1800))
            .build();
    when(debtRepository.findAll(any(Specification.class), any(Pageable.class)))
        .thenReturn(new PageImpl<>(List.of(first, second)));
    when(paymentRepository.sumAmountByDebtIdsAndStatus(any(), any()))
        .thenReturn(List.<Object[]>of());
    when(settlementRepository.findAllById(any()))
        .thenReturn(
            List.of(
                settlementRow(SETTLEMENT_ID, "STL-202611-0007", "Ten A", "Name A", "Org A"),
                settlementRow(secondSettlementId, "STL-202611-0008", "Ten B", "Name B", "Org B")));

    PageResponse<AdminDebtSummaryResponse> page =
        service.list(null, null, null, null, null, new SortablePageRequest());

    assertThat(page.getContent()).hasSize(2);
    AdminDebtSummaryResponse firstRow = page.getContent().get(0);
    assertThat(firstRow.settlementNumber()).isEqualTo("STL-202611-0007");
    assertThat(firstRow.eventNameVi()).isEqualTo("Ten A");
    assertThat(firstRow.eventNameEn()).isEqualTo("Name A");
    assertThat(firstRow.organizerName()).isEqualTo("Org A");
    AdminDebtSummaryResponse secondRow = page.getContent().get(1);
    assertThat(secondRow.settlementNumber()).isEqualTo("STL-202611-0008");
    assertThat(secondRow.eventNameVi()).isEqualTo("Ten B");
    assertThat(secondRow.eventNameEn()).isEqualTo("Name B");
    assertThat(secondRow.organizerName()).isEqualTo("Org B");

    @SuppressWarnings("unchecked")
    ArgumentCaptor<Iterable<UUID>> idsCaptor = ArgumentCaptor.forClass(Iterable.class);
    verify(settlementRepository, times(1)).findAllById(idsCaptor.capture());
    assertThat(idsCaptor.getValue()).containsExactlyInAnyOrder(SETTLEMENT_ID, secondSettlementId);
  }

  @Test
  void debtListLeavesNamesNullWhenSettlementRowIsMissing() {
    when(debtRepository.findAll(any(Specification.class), any(Pageable.class)))
        .thenReturn(new PageImpl<>(List.of(unpaidDebt(100_000L))));
    when(paymentRepository.sumAmountByDebtIdsAndStatus(any(), any()))
        .thenReturn(List.<Object[]>of());
    when(settlementRepository.findAllById(any())).thenReturn(List.of());

    PageResponse<AdminDebtSummaryResponse> page =
        service.list(null, null, null, null, null, new SortablePageRequest());

    assertThat(page.getContent()).hasSize(1);
    AdminDebtSummaryResponse row = page.getContent().get(0);
    assertThat(row.settlementId()).isEqualTo(SETTLEMENT_ID);
    assertThat(row.settlementNumber()).isNull();
    assertThat(row.eventNameVi()).isNull();
    assertThat(row.eventNameEn()).isNull();
    assertThat(row.organizerName()).isNull();
  }

  private static Settlement settlementRow(
      UUID settlementId, String number, String nameVi, String nameEn, String organizerName) {
    return Settlement.builder()
        .id(settlementId)
        .eventId(EVENT_ID)
        .orgId(ORG_ID)
        .settlementNumber(number)
        .eventNameVi(nameVi)
        .eventNameEn(nameEn)
        .organizerName(organizerName)
        .status(Settlement.Status.CALCULATED)
        .currency("VND")
        .build();
  }

  private static OrganizerDebt unpaidDebt(long amount) {
    return OrganizerDebt.builder()
        .id(DEBT_ID)
        .settlementId(SETTLEMENT_ID)
        .orgId(ORG_ID)
        .eventId(EVENT_ID)
        .amount(amount)
        .currency("VND")
        .reason(OrganizerDebt.Reason.EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION)
        .status(OrganizerDebt.Status.UNPAID)
        .createdAt(FIXED_NOW.minusSeconds(3600))
        .build();
  }

  private static OrganizerDebtPayment pendingPayment(long amount) {
    return OrganizerDebtPayment.builder()
        .id(PAYMENT_ID)
        .debtId(DEBT_ID)
        .amount(amount)
        .currency("VND")
        .bankTransRef("FT-DEBT-99")
        .proofFileKey("debt-payments/" + DEBT_ID + "/proof.png")
        .paidAt(FIXED_NOW.minusSeconds(600))
        .status(OrganizerDebtPayment.Status.PENDING_VERIFICATION)
        .submittedBy(ADMIN_ID)
        .recordedAt(FIXED_NOW.minusSeconds(300))
        .build();
  }

  private static MockMultipartFile pngFile() {
    byte[] bytes = new byte[] {(byte) 0x89, 'P', 'N', 'G', 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3};
    return new MockMultipartFile("proof", "proof.png", "image/png", bytes);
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

  private static final class InMemoryStorage implements ObjectStorageService {
    private final Set<String> keys = new HashSet<>();

    @Override
    public void upload(String objectKey, InputStream inputStream, long size, String contentType) {
      keys.add(objectKey);
    }

    @Override
    public InputStream download(String objectKey) {
      return InputStream.nullInputStream();
    }

    @Override
    public void delete(String objectKey) {
      keys.remove(objectKey);
    }

    @Override
    public boolean exists(String objectKey) {
      return keys.contains(objectKey);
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
