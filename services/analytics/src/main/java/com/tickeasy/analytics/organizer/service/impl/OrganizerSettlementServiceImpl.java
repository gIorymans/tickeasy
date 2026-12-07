package com.tickeasy.analytics.organizer.service.impl;

import com.tickeasy.analytics.model.entity.OrganizerDebt;
import com.tickeasy.analytics.model.entity.OrganizerDebtPayment;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.model.entity.SettlementHold;
import com.tickeasy.analytics.model.entity.SettlementLine;
import com.tickeasy.analytics.organizer.dto.debt.DebtSummaryResponse;
import com.tickeasy.analytics.organizer.dto.settlement.SettlementDetailResponse;
import com.tickeasy.analytics.organizer.dto.settlement.SettlementStatementResponse;
import com.tickeasy.analytics.organizer.dto.settlement.SettlementSummaryResponse;
import com.tickeasy.analytics.organizer.mapper.OrganizerDebtMapper;
import com.tickeasy.analytics.organizer.mapper.OrganizerSettlementMapper;
import com.tickeasy.analytics.organizer.security.OrganizerFinanceAccessGuard;
import com.tickeasy.analytics.organizer.service.OrganizerSettlementService;
import com.tickeasy.analytics.repository.OrganizerDebtPaymentRepository;
import com.tickeasy.analytics.repository.OrganizerDebtRepository;
import com.tickeasy.analytics.repository.SettlementHoldRepository;
import com.tickeasy.analytics.repository.SettlementLineRepository;
import com.tickeasy.analytics.repository.SettlementPayoutRepository;
import com.tickeasy.analytics.repository.SettlementRepository;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.common.dto.SortablePageRequest;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.jpa.PageMapper;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class OrganizerSettlementServiceImpl implements OrganizerSettlementService {
  private static final Map<String, String> SORTS =
      Map.of(
          "createdAt", "createdAt",
          "calculatedAt", "calculatedAt",
          "payoutDueAt", "payoutDueAt",
          "lastSessionEndsAt", "lastSessionEndsAt");
  private static final String ID = "id";

  // Statement order shown to organizers: sales, discounts, fees, refunds, then adjustments.
  private static final List<SettlementLine.Type> STATEMENT_ORDER =
      List.of(
          SettlementLine.Type.TICKET_SALE,
          SettlementLine.Type.ORGANIZER_FUNDED_DISCOUNT,
          SettlementLine.Type.PLATFORM_FUNDED_DISCOUNT,
          SettlementLine.Type.PLATFORM_MARKETING_SUBSIDY,
          SettlementLine.Type.PLATFORM_FEE,
          SettlementLine.Type.GATEWAY_PAYMENT_FEE,
          SettlementLine.Type.GATEWAY_REFUND_FEE,
          SettlementLine.Type.REFUND_TO_BUYER,
          SettlementLine.Type.BUYER_CANCELLATION_RETENTION,
          SettlementLine.Type.ORGANIZER_CANCELLATION_LIABILITY);
  private static final Comparator<SettlementLine> LINE_ORDER =
      Comparator.<SettlementLine>comparingInt(line -> STATEMENT_ORDER.indexOf(line.getItemType()))
          .thenComparing(
              SettlementLine::getSessionStartAt, Comparator.nullsFirst(Comparator.naturalOrder()))
          .thenComparing(
              SettlementLine::getTicketClassName, Comparator.nullsFirst(Comparator.naturalOrder()))
          .thenComparing(SettlementLine::getId);

  private final OrganizerFinanceAccessGuard guard;
  private final SettlementRepository settlements;
  private final SettlementPayoutRepository payouts;
  private final SettlementHoldRepository holds;
  private final SettlementLineRepository lines;
  private final OrganizerDebtRepository debts;
  private final OrganizerDebtPaymentRepository debtPayments;
  private final OrganizerSettlementMapper mapper;
  private final OrganizerDebtMapper debtMapper;

  @Override
  @Transactional(readOnly = true)
  public PageResponse<SettlementSummaryResponse> list(
      UUID organizationId,
      UUID actorId,
      String status,
      UUID eventId,
      SortablePageRequest pageRequest) {
    Settlement.Status statusFilter = parseStatus(status);
    guard.requireManager(organizationId, actorId);

    Specification<Settlement> spec =
        (root, query, cb) -> cb.equal(root.get("orgId"), organizationId);
    if (statusFilter != null) {
      spec = spec.and((root, query, cb) -> cb.equal(root.get("status"), statusFilter));
    }
    if (eventId != null) {
      spec = spec.and((root, query, cb) -> cb.equal(root.get("eventId"), eventId));
    }
    Page<Settlement> page =
        settlements.findAll(spec, PageMapper.toPageable(pageRequest, SORTS, ID));

    Map<UUID, Long> paid = new HashMap<>();
    if (!page.isEmpty()) {
      for (Object[] row :
          payouts.sumAmountBySettlementIds(
              page.getContent().stream().map(Settlement::getId).toList())) {
        paid.put((UUID) row[0], ((Number) row[1]).longValue());
      }
    }
    return PageMapper.toPageResponse(
        page,
        settlement -> mapper.toSummary(settlement, paid.getOrDefault(settlement.getId(), 0L)));
  }

  @Override
  @Transactional(readOnly = true)
  public SettlementDetailResponse get(UUID organizationId, UUID actorId, UUID settlementId) {
    guard.requireManager(organizationId, actorId);
    Settlement settlement = load(organizationId, settlementId);
    return mapper.toDetail(
        settlement,
        payouts.sumAmountBySettlementId(settlement.getId()),
        holds.findBySettlementIdAndStatusOrderByCreatedAtAsc(
            settlement.getId(), SettlementHold.Status.ACTIVE),
        payouts.findBySettlementIdOrderByPaidAtAsc(settlement.getId()),
        debtOf(settlement));
  }

  @Override
  @Transactional(readOnly = true)
  public SettlementStatementResponse getStatement(
      UUID organizationId, UUID actorId, UUID settlementId) {
    guard.requireManager(organizationId, actorId);
    Settlement settlement = load(organizationId, settlementId);
    List<SettlementLine> ordered =
        lines.findBySettlementId(settlement.getId()).stream().sorted(LINE_ORDER).toList();
    return mapper.toStatement(
        settlement,
        payouts.sumAmountBySettlementId(settlement.getId()),
        ordered,
        payouts.findBySettlementIdOrderByPaidAtAsc(settlement.getId()),
        debtOf(settlement));
  }

  private Settlement load(UUID organizationId, UUID settlementId) {
    return settlements
        .findByIdAndOrgId(settlementId, organizationId)
        .orElseThrow(() -> new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_NOT_FOUND));
  }

  private DebtSummaryResponse debtOf(Settlement settlement) {
    return debts
        .findBySettlementId(settlement.getId())
        .map(
            (OrganizerDebt debt) ->
                debtMapper.toSummary(
                    debt,
                    debtPayments.sumAmountByDebtIdAndStatus(
                        debt.getId(), OrganizerDebtPayment.Status.VERIFIED)))
        .orElse(null);
  }

  private Settlement.Status parseStatus(String status) {
    if (status == null || status.isBlank()) {
      return null;
    }
    try {
      return Settlement.Status.valueOf(status.trim().toUpperCase(Locale.ROOT));
    } catch (IllegalArgumentException exception) {
      throw new BusinessException(ErrorCode.ANALYTICS_SETTLEMENT_STATUS_INVALID);
    }
  }
}
