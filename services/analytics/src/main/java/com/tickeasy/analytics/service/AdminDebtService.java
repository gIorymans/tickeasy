package com.tickeasy.analytics.service;

import com.tickeasy.analytics.model.dto.debt.AdminDebtDetailResponse;
import com.tickeasy.analytics.model.dto.debt.AdminDebtPaymentResponse;
import com.tickeasy.analytics.model.dto.debt.AdminDebtSummaryResponse;
import com.tickeasy.analytics.model.dto.debt.RecordAdminDebtPaymentRequest;
import com.tickeasy.analytics.model.dto.debt.RejectDebtPaymentRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.dto.SortablePageRequest;
import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;

public interface AdminDebtService {

  PageResponse<AdminDebtSummaryResponse> list(
      String status, UUID orgId, UUID eventId, SortablePageRequest pageRequest);

  AdminDebtDetailResponse get(UUID debtId);

  AdminDebtPaymentResponse recordPayment(
      UUID actorId, UUID debtId, RecordAdminDebtPaymentRequest request, MultipartFile proof);

  AdminDebtPaymentResponse verifyPayment(UUID actorId, UUID paymentId);

  AdminDebtPaymentResponse rejectPayment(
      UUID actorId, UUID paymentId, RejectDebtPaymentRequest request);
}
