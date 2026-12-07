package com.tickeasy.analytics.organizer.service.impl;

import com.tickeasy.analytics.model.entity.OrganizerDebt;
import com.tickeasy.analytics.model.entity.OrganizerDebtPayment;
import com.tickeasy.analytics.organizer.dto.debt.DebtDetailResponse;
import com.tickeasy.analytics.organizer.dto.debt.DebtPageResponse;
import com.tickeasy.analytics.organizer.dto.debt.DebtPaymentResponse;
import com.tickeasy.analytics.organizer.dto.debt.SubmitDebtPaymentRequest;
import com.tickeasy.analytics.organizer.mapper.OrganizerDebtMapper;
import com.tickeasy.analytics.organizer.security.OrganizerFinanceAccessGuard;
import com.tickeasy.analytics.organizer.service.OrganizerDebtService;
import com.tickeasy.analytics.repository.OrganizerDebtPaymentRepository;
import com.tickeasy.analytics.repository.OrganizerDebtRepository;
import com.tickeasy.analytics.storage.TransferProofStorage;
import com.tickeasy.common.dto.SortablePageRequest;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.jpa.PageMapper;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;

@Service
@RequiredArgsConstructor
public class OrganizerDebtServiceImpl implements OrganizerDebtService {
  private static final Map<String, String> SORTS =
      Map.of("createdAt", "createdAt", "amount", "amount");
  private static final String ID = "id";

  private final OrganizerFinanceAccessGuard guard;
  private final OrganizerDebtRepository debts;
  private final OrganizerDebtPaymentRepository payments;
  private final OrganizerDebtMapper mapper;
  private final TransferProofStorage proofs;
  private final TransactionTemplate transactions;

  @Override
  @Transactional(readOnly = true)
  public DebtPageResponse list(
      UUID organizationId, UUID actorId, String status, SortablePageRequest pageRequest) {
    OrganizerDebt.Status statusFilter = parseStatus(status);
    guard.requireManager(organizationId, actorId);

    Specification<OrganizerDebt> spec =
        (root, query, cb) -> cb.equal(root.get("orgId"), organizationId);
    if (statusFilter != null) {
      spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), statusFilter));
    }
    Page<OrganizerDebt> page = debts.findAll(spec, PageMapper.toPageable(pageRequest, SORTS, ID));

    Map<UUID, Long> verified = new HashMap<>();
    if (!page.isEmpty()) {
      for (Object[] row :
          payments.sumAmountByDebtIdsAndStatus(
              page.getContent().stream().map(OrganizerDebt::getId).toList(),
              OrganizerDebtPayment.Status.VERIFIED)) {
        verified.put((UUID) row[0], ((Number) row[1]).longValue());
      }
    }
    return new DebtPageResponse(
        PageMapper.toPageResponse(
            page, debt -> mapper.toSummary(debt, verified.getOrDefault(debt.getId(), 0L))),
        debts.sumAmountByOrgIdAndStatus(organizationId, OrganizerDebt.Status.UNPAID));
  }

  @Override
  @Transactional(readOnly = true)
  public DebtDetailResponse get(UUID organizationId, UUID actorId, UUID debtId) {
    guard.requireManager(organizationId, actorId);
    OrganizerDebt debt =
        debts
            .findByIdAndOrgId(debtId, organizationId)
            .orElseThrow(() -> new BusinessException(ErrorCode.ANALYTICS_DEBT_NOT_FOUND));
    return mapper.toDetail(
        debt, verifiedAmount(debt), payments.findByDebtIdOrderByRecordedAtDesc(debt.getId()));
  }

  @Override
  public DebtPaymentResponse submitPayment(
      UUID organizationId,
      UUID actorId,
      UUID debtId,
      SubmitDebtPaymentRequest request,
      MultipartFile proof) {
    guard.requireManager(organizationId, actorId);
    String bankTransRef = request.getBankTransRef().trim();
    proofs.validate(proof, ErrorCode.ANALYTICS_DEBT_PAYMENT_PROOF_INVALID);
    // Fail fast before uploading; the same checks run again under the debt lock.
    OrganizerDebt current =
        debts
            .findByIdAndOrgId(debtId, organizationId)
            .orElseThrow(() -> new BusinessException(ErrorCode.ANALYTICS_DEBT_NOT_FOUND));
    requireSubmittable(current, request.getAmount(), bankTransRef);

    String proofKey =
        proofs.upload(
            "debt-payments", debtId, proof, ErrorCode.ANALYTICS_DEBT_PAYMENT_PROOF_INVALID);
    try {
      return transactions.execute(
          status -> {
            OrganizerDebt debt =
                debts
                    .findByIdAndOrgIdForUpdate(debtId, organizationId)
                    .orElseThrow(() -> new BusinessException(ErrorCode.ANALYTICS_DEBT_NOT_FOUND));
            requireSubmittable(debt, request.getAmount(), bankTransRef);
            OrganizerDebtPayment payment =
                payments.saveAndFlush(
                    OrganizerDebtPayment.builder()
                        .debtId(debt.getId())
                        .amount(request.getAmount())
                        .currency(debt.getCurrency())
                        .bankTransRef(bankTransRef)
                        .proofFileKey(proofKey)
                        .paidAt(request.getPaidAt())
                        .status(OrganizerDebtPayment.Status.PENDING_VERIFICATION)
                        .submittedBy(actorId)
                        .note(blankToNull(request.getNote()))
                        .build());
            return mapper.toPayment(payment);
          });
    } catch (DataIntegrityViolationException exception) {
      // bank_trans_ref is the only unique column a concurrent submission can collide on.
      proofs.deleteQuietly(proofKey);
      throw new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_TAKEN);
    } catch (RuntimeException exception) {
      proofs.deleteQuietly(proofKey);
      throw exception;
    }
  }

  // Only full payments of a debt are supported, so one pending payment already covers it.
  private void requireSubmittable(OrganizerDebt debt, long amount, String bankTransRef) {
    if (debt.getStatus() != OrganizerDebt.Status.UNPAID) {
      throw new BusinessException(ErrorCode.ANALYTICS_DEBT_ALREADY_PAID);
    }
    if (payments.existsByDebtIdAndStatus(
        debt.getId(), OrganizerDebtPayment.Status.PENDING_VERIFICATION)) {
      throw new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_PENDING);
    }
    if (amount != mapper.remaining(debt, verifiedAmount(debt))) {
      throw new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_AMOUNT_MISMATCH);
    }
    if (payments.existsByBankTransRef(bankTransRef)) {
      throw new BusinessException(ErrorCode.ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_TAKEN);
    }
  }

  private long verifiedAmount(OrganizerDebt debt) {
    return payments.sumAmountByDebtIdAndStatus(debt.getId(), OrganizerDebtPayment.Status.VERIFIED);
  }

  private OrganizerDebt.Status parseStatus(String status) {
    if (status == null || status.isBlank()) {
      return null;
    }
    try {
      return OrganizerDebt.Status.valueOf(status.trim().toUpperCase(Locale.ROOT));
    } catch (IllegalArgumentException exception) {
      throw new BusinessException(ErrorCode.ANALYTICS_DEBT_STATUS_INVALID);
    }
  }

  private String blankToNull(String value) {
    return value == null || value.isBlank() ? null : value.trim();
  }
}
