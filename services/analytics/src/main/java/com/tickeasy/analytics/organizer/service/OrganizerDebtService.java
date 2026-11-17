package com.tickeasy.analytics.organizer.service;

import com.tickeasy.analytics.organizer.dto.debt.DebtDetailResponse;
import com.tickeasy.analytics.organizer.dto.debt.DebtPageResponse;
import com.tickeasy.analytics.organizer.dto.debt.DebtPaymentResponse;
import com.tickeasy.analytics.organizer.dto.debt.SubmitDebtPaymentRequest;
import com.tickeasy.common.dto.SortablePageRequest;
import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;

/**
 * Debts of the caller's organization, available to organization managers only. A debt of another
 * organization is reported as not found.
 */
public interface OrganizerDebtService {

  /**
   * Lists debts, newest first by default, with the organization's unpaid total.
   *
   * @param status optional debt status filter
   * @param pageRequest sortable by {@code createdAt} or {@code amount}
   */
  DebtPageResponse list(
      UUID organizationId, UUID actorId, String status, SortablePageRequest pageRequest);

  DebtDetailResponse get(UUID organizationId, UUID actorId, UUID debtId);

  /**
   * Records a bank transfer the organizer made for the whole remaining debt. The payment waits for
   * an accountant to verify it; the debt stays UNPAID until then.
   *
   * @throws com.tickeasy.common.exception.BusinessException {@code ANALYTICS_DEBT_ALREADY_PAID},
   *     {@code ANALYTICS_DEBT_PAYMENT_PENDING}, {@code ANALYTICS_DEBT_PAYMENT_AMOUNT_MISMATCH},
   *     {@code ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_TAKEN} or {@code
   *     ANALYTICS_DEBT_PAYMENT_PROOF_INVALID}
   */
  DebtPaymentResponse submitPayment(
      UUID organizationId,
      UUID actorId,
      UUID debtId,
      SubmitDebtPaymentRequest request,
      MultipartFile proof);
}
