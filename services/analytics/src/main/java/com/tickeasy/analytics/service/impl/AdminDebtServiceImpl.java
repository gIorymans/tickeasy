package com.tickeasy.analytics.service.impl;

import com.tickeasy.analytics.event.producer.SettlementOutboxPublisher;
import com.tickeasy.analytics.model.dto.debt.AdminDebtDetailResponse;
import com.tickeasy.analytics.model.dto.debt.AdminDebtPaymentResponse;
import com.tickeasy.analytics.model.dto.debt.AdminDebtSummaryResponse;
import com.tickeasy.analytics.model.dto.debt.RecordAdminDebtPaymentRequest;
import com.tickeasy.analytics.model.dto.debt.RejectDebtPaymentRequest;
import com.tickeasy.analytics.model.entity.OrganizerDebt;
import com.tickeasy.analytics.model.entity.OrganizerDebtPayment;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.repository.OrganizerDebtPaymentRepository;
import com.tickeasy.analytics.repository.OrganizerDebtRepository;
import com.tickeasy.analytics.repository.SettlementRepository;
import com.tickeasy.analytics.service.AdminDebtService;
import com.tickeasy.analytics.service.support.AdminDebtMapper;
import com.tickeasy.analytics.storage.TransferProofStorage;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.dto.SortablePageRequest;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.jpa.PageMapper;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class AdminDebtServiceImpl implements AdminDebtService {

  private static final Map<String, String> SORTS =
      Map.of("createdAt", "createdAt", "amount", "amount", "settledAt", "settledAt");
  private static final String ID = "id";
  private static final int MAX_REJECT_REASON_LENGTH = 255;

  private final OrganizerDebtRepository debtRepository;
  private final OrganizerDebtPaymentRepository paymentRepository;
  private final SettlementRepository settlementRepository;
  private final TransferProofStorage proofStorage;
  private final SettlementOutboxPublisher outboxPublisher;
  private final AdminDebtMapper mapper;
  private final TransactionTemplate transactionTemplate;
  private final Clock clock;

  @Override
  public PageResponse<AdminDebtSummaryResponse> list(
      String status,
      UUID orgId,
      UUID eventId,
      String reason,
      String keyword,
      SortablePageRequest pageRequest) {
    OrganizerDebt.Status statusFilter = parseStatus(status);
    OrganizerDebt.Reason reasonFilter = parseReason(reason);
    List<Specification<OrganizerDebt>> specs = new ArrayList<>();
    if (statusFilter != null) {
      specs.add((root, query, cb) -> cb.equal(root.get("status"), statusFilter));
    }
    if (orgId != null) {
      specs.add((root, query, cb) -> cb.equal(root.get("orgId"), orgId));
    }
    if (eventId != null) {
      specs.add((root, query, cb) -> cb.equal(root.get("eventId"), eventId));
    }
    if (reasonFilter != null) {
      specs.add((root, query, cb) -> cb.equal(root.get("reason"), reasonFilter));
    }
    String trimmedKeyword = blankToNull(keyword);
    if (trimmedKeyword != null) {
      specs.add(matchesKeyword(trimmedKeyword));
    }

    Page<OrganizerDebt> page =
        debtRepository.findAll(
            Specification.allOf(specs), PageMapper.toPageable(pageRequest, SORTS, ID));
    Map<UUID, Long> verifiedByDebt = loadVerifiedAmounts(page.getContent());
    Map<UUID, Settlement> settlementsById = loadSettlements(page.getContent());
    return PageMapper.toPageResponse(
        page,
        debt ->
            mapper.toSummary(
                debt,
                verifiedByDebt.getOrDefault(debt.getId(), 0L),
                settlementsById.get(debt.getSettlementId())));
  }

  @Override
  public AdminDebtDetailResponse get(UUID debtId) {
    DebtDetailSnapshot snapshot =
        transactionTemplate.execute(
            status -> {
              status.setRollbackOnly();
              OrganizerDebt debt =
                  debtRepository
                      .findById(debtId)
                      .orElseThrow(() -> new BusinessException(ErrorCode.ANALYTICS_DEBT_NOT_FOUND));
              return new DebtDetailSnapshot(
                  debt,
                  settlementRepository.findById(debt.getSettlementId()).orElse(null),
                  verifiedAmount(debt.getId()),
                  paymentRepository.findByDebtIdOrderByRecordedAtDesc(debt.getId()));
            });
    return mapper.toDetail(
        snapshot.debt(), snapshot.verifiedAmount(), snapshot.payments(), snapshot.settlement());
  }

  @Override
  public AdminDebtPaymentResponse recordPayment(
      UUID actorId, UUID debtId, RecordAdminDebtPaymentRequest request, MultipartFile proof) {
    String bankTransRef = request.getBankTransRef().trim();
    proofStorage.validate(proof, ErrorCode.ANALYTICS_DEBT_PAYMENT_PROOF_INVALID);

    OrganizerDebt current =
        debtRepository
            .findById(debtId)
            .orElseThrow(() -> new BusinessException(ErrorCode.ANALYTICS_DEBT_NOT_FOUND));
    requireSubmittable(current, request.getAmount(), bankTransRef);

    String proofKey =
        proofStorage.upload(
            "debt-payments", debtId, proof, ErrorCode.ANALYTICS_DEBT_PAYMENT_PROOF_INVALID);
    OrganizerDebtPayment savedPayment;
    try {
      savedPayment =
          transactionTemplate.execute(
              status -> {
                OrganizerDebt debt =
                    debtRepository
                        .findByIdForUpdate(debtId)
                        .orElseThrow(
                            () -> new BusinessException(ErrorCode.ANALYTICS_DEBT_NOT_FOUND));
                requireSubmittable(debt, request.getAmount(), bankTransRef);

                return paymentRepository.saveAndFlush(
                    OrganizerDebtPayment.builder()
                        .debtId(debt.getId())
                        .amount(request.getAmount())
                        .currency(debt.getCurrency())
                        .bankTransRef(bankTransRef)
                        .proofFileKey(proofKey)
                        .paidAt(request.getPaidAt())
                        .status(OrganizerDebtPayment.Status.PENDING_VERIFICATION)
                        .submittedBy(actorId)
                        .recordedAt(Instant.now(clock))
                        .note(blankToNull(request.getNote()))
                        .build());
              });
    } catch (DataIntegrityViolationException ex) {
      proofStorage.deleteQuietly(proofKey);
      throw new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_TAKEN);
    } catch (RuntimeException ex) {
      proofStorage.deleteQuietly(proofKey);
      throw ex;
    }
    return mapper.toPayment(savedPayment);
  }

  @Override
  public AdminDebtPaymentResponse verifyPayment(UUID actorId, UUID paymentId) {
    OrganizerDebtPayment initial =
        paymentRepository
            .findById(paymentId)
            .orElseThrow(() -> new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_NOT_FOUND));

    OrganizerDebtPayment saved =
        transactionTemplate.execute(
            status -> {
              OrganizerDebt debt =
                  debtRepository
                      .findByIdForUpdate(initial.getDebtId())
                      .orElseThrow(() -> new BusinessException(ErrorCode.ANALYTICS_DEBT_NOT_FOUND));
              OrganizerDebtPayment payment =
                  paymentRepository
                      .findByIdForUpdate(paymentId)
                      .orElseThrow(
                          () -> new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_NOT_FOUND));

              if (payment.getStatus() != OrganizerDebtPayment.Status.PENDING_VERIFICATION) {
                throw new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_NOT_PENDING);
              }
              if (debt.getStatus() != OrganizerDebt.Status.UNPAID) {
                throw new BusinessException(ErrorCode.ANALYTICS_DEBT_ALREADY_PAID);
              }
              if (payment.getAmount() != debt.getAmount()) {
                throw new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_AMOUNT_MISMATCH);
              }

              Instant now = Instant.now(clock);
              payment.setStatus(OrganizerDebtPayment.Status.VERIFIED);
              payment.setVerifiedBy(actorId);
              payment.setVerifiedAt(now);
              OrganizerDebtPayment savedPayment = paymentRepository.save(payment);

              debt.setStatus(OrganizerDebt.Status.PAID);
              debt.setSettledAt(now);
              OrganizerDebt savedDebt = debtRepository.save(debt);

              outboxPublisher.publishOrganizerDebtPaid(savedDebt, savedPayment);
              return savedPayment;
            });
    return mapper.toPayment(saved);
  }

  @Override
  public AdminDebtPaymentResponse rejectPayment(
      UUID actorId, UUID paymentId, RejectDebtPaymentRequest request) {
    String reason = request == null ? null : blankToNull(request.reason());
    if (reason == null || reason.length() > MAX_REJECT_REASON_LENGTH) {
      throw new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_REJECT_REASON_REQUIRED);
    }

    OrganizerDebtPayment initial =
        paymentRepository
            .findById(paymentId)
            .orElseThrow(() -> new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_NOT_FOUND));

    OrganizerDebtPayment saved =
        transactionTemplate.execute(
            status -> {
              debtRepository
                  .findByIdForUpdate(initial.getDebtId())
                  .orElseThrow(() -> new BusinessException(ErrorCode.ANALYTICS_DEBT_NOT_FOUND));
              OrganizerDebtPayment payment =
                  paymentRepository
                      .findByIdForUpdate(paymentId)
                      .orElseThrow(
                          () -> new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_NOT_FOUND));

              if (payment.getStatus() != OrganizerDebtPayment.Status.PENDING_VERIFICATION) {
                throw new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_NOT_PENDING);
              }

              payment.setStatus(OrganizerDebtPayment.Status.REJECTED);
              payment.setRejectedReason(reason);
              payment.setVerifiedBy(actorId);
              return paymentRepository.save(payment);
            });
    return mapper.toPayment(saved);
  }

  private void requireSubmittable(OrganizerDebt debt, long amount, String bankTransRef) {
    if (debt.getStatus() != OrganizerDebt.Status.UNPAID) {
      throw new BusinessException(ErrorCode.ANALYTICS_DEBT_ALREADY_PAID);
    }
    if (paymentRepository.existsByDebtIdAndStatus(
        debt.getId(), OrganizerDebtPayment.Status.PENDING_VERIFICATION)) {
      throw new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_PENDING);
    }
    if (amount != mapper.remaining(debt, verifiedAmount(debt.getId()))) {
      throw new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_AMOUNT_MISMATCH);
    }
    if (paymentRepository.existsByBankTransRef(bankTransRef)) {
      throw new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_TAKEN);
    }
  }

  private long verifiedAmount(UUID debtId) {
    return paymentRepository.sumAmountByDebtIdAndStatus(
        debtId, OrganizerDebtPayment.Status.VERIFIED);
  }

  private Map<UUID, Long> loadVerifiedAmounts(List<OrganizerDebt> debts) {
    Map<UUID, Long> verified = new HashMap<>();
    if (debts.isEmpty()) {
      return verified;
    }
    List<UUID> ids = debts.stream().map(OrganizerDebt::getId).toList();
    for (Object[] row :
        paymentRepository.sumAmountByDebtIdsAndStatus(ids, OrganizerDebtPayment.Status.VERIFIED)) {
      verified.put((UUID) row[0], ((Number) row[1]).longValue());
    }
    return verified;
  }

  private Map<UUID, Settlement> loadSettlements(List<OrganizerDebt> debts) {
    Map<UUID, Settlement> settlements = new HashMap<>();
    if (debts.isEmpty()) {
      return settlements;
    }
    List<UUID> ids = debts.stream().map(OrganizerDebt::getSettlementId).distinct().toList();
    for (Settlement settlement : settlementRepository.findAllById(ids)) {
      settlements.put(settlement.getId(), settlement);
    }
    return settlements;
  }

  /** A debt carries no names of its own, so those are matched on its settlement. */
  private static Specification<OrganizerDebt> matchesKeyword(String keyword) {
    String escaped =
        keyword
            .toLowerCase(Locale.ROOT)
            .replace("\\", "\\\\")
            .replace("%", "\\%")
            .replace("_", "\\_");
    String pattern = "%" + escaped + "%";
    return (root, query, cb) -> {
      Subquery<UUID> named = query.subquery(UUID.class);
      Root<Settlement> settlement = named.from(Settlement.class);
      named
          .select(settlement.get("id"))
          .where(
              cb.or(
                  Stream.of("settlementNumber", "eventNameVi", "eventNameEn", "organizerName")
                      .map(
                          field ->
                              cb.like(
                                  cb.lower(cb.coalesce(settlement.<String>get(field), "")),
                                  pattern,
                                  '\\'))
                      .toArray(Predicate[]::new)));
      return cb.or(
          cb.like(cb.lower(root.get("id").as(String.class)), pattern, '\\'),
          root.get("settlementId").in(named));
    };
  }

  private static OrganizerDebt.Reason parseReason(String reason) {
    if (reason == null || reason.isBlank()) {
      return null;
    }
    try {
      return OrganizerDebt.Reason.valueOf(reason.trim().toUpperCase(Locale.ROOT));
    } catch (IllegalArgumentException ex) {
      throw new BusinessException(ErrorCode.VALIDATION_ERROR);
    }
  }

  private static OrganizerDebt.Status parseStatus(String status) {
    if (status == null || status.isBlank()) {
      return null;
    }
    try {
      return OrganizerDebt.Status.valueOf(status.trim().toUpperCase(Locale.ROOT));
    } catch (IllegalArgumentException ex) {
      throw new BusinessException(ErrorCode.ANALYTICS_DEBT_STATUS_INVALID);
    }
  }

  private static String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }

  private record DebtDetailSnapshot(
      OrganizerDebt debt,
      Settlement settlement,
      long verifiedAmount,
      List<OrganizerDebtPayment> payments) {}
}
