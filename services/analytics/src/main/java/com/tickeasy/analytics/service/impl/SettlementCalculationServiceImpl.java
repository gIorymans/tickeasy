package com.tickeasy.analytics.service.impl;

import com.tickeasy.analytics.event.producer.SettlementOutboxPublisher;
import com.tickeasy.analytics.grpc.BookingSettlementEligibilityPort;
import com.tickeasy.analytics.grpc.CatalogEventPort;
import com.tickeasy.analytics.grpc.CatalogRefundCheckPort;
import com.tickeasy.analytics.model.entity.EventSalesDaily;
import com.tickeasy.analytics.model.entity.OrganizerDebt;
import com.tickeasy.analytics.model.entity.OrganizerDebtPayment;
import com.tickeasy.analytics.model.entity.Settlement;
import com.tickeasy.analytics.model.entity.SettlementApprovalRevocation;
import com.tickeasy.analytics.model.entity.SettlementFinancialFact;
import com.tickeasy.analytics.model.entity.SettlementHold;
import com.tickeasy.analytics.model.entity.SettlementLine;
import com.tickeasy.analytics.repository.EventSalesDailyRepository;
import com.tickeasy.analytics.repository.OrganizerDebtPaymentRepository;
import com.tickeasy.analytics.repository.OrganizerDebtRepository;
import com.tickeasy.analytics.repository.SettlementApprovalRevocationRepository;
import com.tickeasy.analytics.repository.SettlementFinancialFactRepository;
import com.tickeasy.analytics.repository.SettlementHoldRepository;
import com.tickeasy.analytics.repository.SettlementLineRepository;
import com.tickeasy.analytics.repository.SettlementPayoutRepository;
import com.tickeasy.analytics.repository.SettlementRepository;
import com.tickeasy.analytics.service.SettlementCalculationService;
import com.tickeasy.analytics.service.SettlementParameterValuesReader;
import com.tickeasy.analytics.service.support.SettlementMilestones;
import com.tickeasy.analytics.service.support.SettlementNameResolver;
import com.tickeasy.analytics.service.support.SettlementNumberGenerator;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.util.BusinessDays;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Slf4j
@Service
@RequiredArgsConstructor
public class SettlementCalculationServiceImpl implements SettlementCalculationService {

  private static final String DEFAULT_CURRENCY = "VND";
  private static final String RECALCULATED_REVOKE_REASON = "SETTLEMENT_RECALCULATED";
  private static final SettlementNameResolver.SettlementNames NO_NAMES =
      new SettlementNameResolver.SettlementNames(null, null, null);

  /** Lines of approved settlements only gain a breakdown of the same total, never new amounts. */
  private static final List<Settlement.Status> LINE_BACKFILL_STATUSES =
      List.of(Settlement.Status.CALCULATED, Settlement.Status.ON_HOLD, Settlement.Status.APPROVED);

  private final SettlementRepository settlementRepository;
  private final SettlementFinancialFactRepository factRepository;
  private final SettlementLineRepository lineRepository;
  private final SettlementHoldRepository holdRepository;
  private final SettlementPayoutRepository payoutRepository;
  private final SettlementApprovalRevocationRepository revocationRepository;
  private final OrganizerDebtRepository debtRepository;
  private final OrganizerDebtPaymentRepository debtPaymentRepository;
  private final CatalogEventPort catalogEventPort;
  private final BookingSettlementEligibilityPort bookingEligibilityPort;
  private final CatalogRefundCheckPort catalogRefundCheckPort;
  private final SettlementOutboxPublisher outboxPublisher;
  private final TransactionTemplate transactionTemplate;
  private final SettlementParameterValuesReader settlementParameterValuesReader;
  private final SettlementNumberGenerator settlementNumberGenerator;
  private final SettlementNameResolver settlementNameResolver;
  private final EventSalesDailyRepository eventSalesDailyRepository;
  private final Clock clock;

  /** Settlements already tried by the ticket class line backfill in this run of the service. */
  private final Set<UUID> lineBackfillTried = ConcurrentHashMap.newKeySet();

  /** Settlements the D backfill cannot fill, such as deleted events; not retried every run. */
  private final Set<UUID> backfillSkipped = ConcurrentHashMap.newKeySet();

  @Override
  public Optional<Settlement> tryCalculateIfEligible(UUID eventId) {
    CatalogEventPort.CatalogEventSessions eventSessions =
        catalogEventPort.getEventSessions(eventId);
    List<CatalogEventPort.CatalogSessionInfo> sessions = eventSessions.sessions();
    if (sessions == null || sessions.isEmpty()) {
      return Optional.empty();
    }
    Instant now = Instant.now(clock);
    for (CatalogEventPort.CatalogSessionInfo session : sessions) {
      boolean ended = session.endsAt() != null && !session.endsAt().isAfter(now);
      if (!SettlementMilestones.isCancelled(session) && !ended) {
        return Optional.empty();
      }
    }
    Instant latestActiveEndAt = SettlementMilestones.lastActiveSessionEnd(sessions);

    BookingSettlementEligibilityPort.EligibilityResult bookingEligibility =
        bookingEligibilityPort.checkEventSettlementEligibility(eventId);
    if (!bookingEligibility.eligible()
        || bookingEligibility.hasPendingCancellations()
        || bookingEligibility.hasPendingRefundBatches()) {
      return Optional.empty();
    }

    CatalogRefundCheckPort.PendingRefundStatus catalogRefundStatus =
        catalogRefundCheckPort.checkPendingRefundRequests(eventId);
    if (catalogRefundStatus.hasPendingRefundRequests()) {
      return Optional.empty();
    }

    Instant payoutDueAt =
        latestActiveEndAt == null
            ? null
            : BusinessDays.plus(
                latestActiveEndAt,
                settlementParameterValuesReader.readInt(
                    SettlementParameterValuesReader.PAYOUT_DEADLINE_BUSINESS_DAYS));
    return calculate(eventId, latestActiveEndAt, payoutDueAt, resolveMissingNames(eventId));
  }

  @Override
  public int backfillLastSessionEnds() {
    int filled = 0;
    for (Settlement settlement :
        settlementRepository.findByLastSessionEndsAtIsNullAndPayoutDueAtIsNotNull()) {
      if (backfillSkipped.contains(settlement.getId())) {
        continue;
      }
      try {
        Instant endsAt =
            SettlementMilestones.lastActiveSessionEnd(
                catalogEventPort.getEventSessions(settlement.getEventId()).sessions());
        if (endsAt == null) {
          backfillSkipped.add(settlement.getId());
          continue;
        }
        Integer updated =
            transactionTemplate.execute(
                status -> settlementRepository.fillLastSessionEndsAt(settlement.getId(), endsAt));
        filled += updated == null ? 0 : updated;
      } catch (BusinessException ex) {
        if (ex.getErrorCode() == ErrorCode.CATALOG_EVENT_NOT_FOUND) {
          backfillSkipped.add(settlement.getId());
        }
        log.warn(
            "Could not fill milestone D of settlement {}: {}", settlement.getId(), ex.getMessage());
      } catch (RuntimeException ex) {
        log.warn(
            "Could not fill milestone D of settlement {}: {}", settlement.getId(), ex.getMessage());
      }
    }
    return filled;
  }

  @Override
  public int backfillTicketClassLines() {
    int split = 0;
    for (Settlement candidate :
        settlementRepository.findWithTicketSalesNotSplitByClass(LINE_BACKFILL_STATUSES)) {
      if (!lineBackfillTried.add(candidate.getId())) {
        continue;
      }
      try {
        Boolean done =
            transactionTemplate.execute(status -> splitTicketSalesByClass(candidate.getEventId()));
        split += Boolean.TRUE.equals(done) ? 1 : 0;
      } catch (RuntimeException ex) {
        log.warn(
            "Could not split ticket sales of settlement {}: {}",
            candidate.getId(),
            ex.getMessage());
      }
    }
    return split;
  }

  private boolean splitTicketSalesByClass(UUID eventId) {
    Optional<Settlement> locked = settlementRepository.findByEventIdForUpdate(eventId);
    if (locked.isEmpty() || !LINE_BACKFILL_STATUSES.contains(locked.get().getStatus())) {
      return false;
    }
    UUID settlementId = locked.get().getId();
    Map<UUID, SessionAccumulator> sessions =
        accumulateSessions(selectWinningFactsByOrder(factRepository.findByEventId(eventId)));
    List<SettlementLine> classLines = ticketClassSaleLines(settlementId, eventId, sessions);
    if (classLines.isEmpty()) {
      return false;
    }
    List<SettlementLine> ticketSales =
        lineRepository.findBySettlementId(settlementId).stream()
            .filter(line -> line.getItemType() == SettlementLine.Type.TICKET_SALE)
            .toList();
    long stored = ticketSales.stream().mapToLong(SettlementLine::getAmount).sum();
    long split = classLines.stream().mapToLong(SettlementLine::getAmount).sum();
    // The facts may have moved on since the settlement was locked; never change its total here.
    if (stored != split) {
      return false;
    }
    lineRepository.deleteAll(ticketSales);
    lineRepository.flush();
    lineRepository.saveAll(classLines);
    return true;
  }

  private static Map<UUID, SessionAccumulator> accumulateSessions(
      Map<UUID, SettlementFinancialFact> winningFactsByOrder) {
    Map<UUID, SessionAccumulator> sessions = new LinkedHashMap<>();
    for (SettlementFinancialFact fact : winningFactsByOrder.values()) {
      sessions
          .computeIfAbsent(
              fact.getSessionId(),
              ignored ->
                  new SessionAccumulator(
                      fact.getSessionId(),
                      fact.getSessionName(),
                      fact.getSessionStartAt(),
                      currencyOf(fact.getCurrency())))
          .accept(fact);
    }
    return sessions;
  }

  @Override
  public Optional<Settlement> calculateForEvent(UUID eventId, Instant payoutDueAt) {
    return calculateForEvent(eventId, payoutDueAt, resolveMissingNames(eventId));
  }

  @Override
  public Optional<Settlement> calculateForEvent(
      UUID eventId, Instant payoutDueAt, SettlementNameResolver.SettlementNames resolvedNames) {
    return calculate(eventId, null, payoutDueAt, resolvedNames);
  }

  private Optional<Settlement> calculate(
      UUID eventId,
      Instant lastSessionEndsAt,
      Instant payoutDueAt,
      SettlementNameResolver.SettlementNames resolvedNames) {
    SettlementNameResolver.SettlementNames names = resolvedNames == null ? NO_NAMES : resolvedNames;
    return transactionTemplate.execute(
        status -> calculateInTransaction(eventId, lastSessionEndsAt, payoutDueAt, names));
  }

  @Override
  public SettlementNameResolver.SettlementNames resolveMissingNames(UUID eventId) {
    Optional<Settlement> snapshot = settlementRepository.findByEventId(eventId);
    if (snapshot.isEmpty()) {
      return settlementNameResolver.resolve(eventId, null);
    }
    Settlement existing = snapshot.get();
    if (!needsNames(existing) || isLockedAgainstRecalculationUnlocked(existing)) {
      return NO_NAMES;
    }
    return settlementNameResolver.resolve(eventId, existing.getOrgId());
  }

  private Optional<Settlement> calculateInTransaction(
      UUID eventId,
      Instant lastSessionEndsAt,
      Instant payoutDueAt,
      SettlementNameResolver.SettlementNames resolvedNames) {
    Optional<Settlement> existingOpt = settlementRepository.findByEventIdForUpdate(eventId);
    Optional<OrganizerDebt> existingDebtOpt = Optional.empty();
    if (existingOpt.isPresent()) {
      Settlement existing = existingOpt.get();
      existingDebtOpt = debtRepository.findBySettlementIdForUpdate(existing.getId());
      if (isLockedAgainstRecalculation(existing, existingDebtOpt)) {
        log.info(
            "Skipping automatic recalculation for settlement {} in status {}",
            existing.getId(),
            existing.getStatus());
        return Optional.of(existing);
      }
    }

    List<SettlementFinancialFact> facts = factRepository.findByEventId(eventId);
    if (facts.isEmpty()) {
      return Optional.empty();
    }

    Map<UUID, SettlementFinancialFact> winningFactsByOrder = selectWinningFactsByOrder(facts);
    EventTotals totals = new EventTotals();
    for (SettlementFinancialFact fact : winningFactsByOrder.values()) {
      totals.accept(fact);
    }
    Map<UUID, SessionAccumulator> sessions = accumulateSessions(winningFactsByOrder);

    long settlementBalance = totals.organizerReceivable - totals.organizerLiability;
    long orgNetAmount = Math.max(settlementBalance, 0L);
    long debtAmount = Math.max(-settlementBalance, 0L);
    Instant now = Instant.now(clock);

    Settlement settlement = existingOpt.orElseGet(Settlement::new);
    settlement.setEventId(eventId);
    settlement.setOrgId(totals.orgId);
    if (settlement.getSettlementNumber() == null) {
      settlement.setSettlementNumber(settlementNumberGenerator.next(now));
    }
    if (isBlank(settlement.getEventNameVi())) {
      settlement.setEventNameVi(resolvedNames.eventNameVi());
    }
    if (isBlank(settlement.getEventNameEn())) {
      settlement.setEventNameEn(resolvedNames.eventNameEn());
    }
    if (isBlank(settlement.getOrganizerName())) {
      settlement.setOrganizerName(resolvedNames.organizerName());
    }
    settlement.setCurrency(totals.currency);
    settlement.setGrossAmount(totals.gross);
    settlement.setDiscountAmount(totals.organizerDiscount + totals.platformDiscount);
    settlement.setOrganizerDiscountAmount(totals.organizerDiscount);
    settlement.setPlatformDiscountAmount(totals.platformDiscount);
    settlement.setPlatformSubsidyAmount(totals.platformSubsidy);
    settlement.setPlatformFeeAmount(totals.platformFee);
    settlement.setGatewayFeeAmount(totals.gatewayPaymentFee + totals.gatewayRefundFee);
    settlement.setRefundedAmount(totals.refunded);
    settlement.setOrganizerReceivableAmount(totals.organizerReceivable);
    settlement.setOrganizerLiabilityAmount(totals.organizerLiability);
    settlement.setOrgNetAmount(orgNetAmount);
    settlement.setDebtAmount(debtAmount);
    settlement.setCalculatedAt(now);
    // D and the payout deadline are fixed together on the first calculation that knows them.
    if (settlement.getPayoutDueAt() == null) {
      settlement.setPayoutDueAt(payoutDueAt);
    }
    if (settlement.getLastSessionEndsAt() == null) {
      settlement.setLastSessionEndsAt(lastSessionEndsAt);
    }
    if (settlement.getCreatedAt() == null) {
      settlement.setCreatedAt(now);
    }
    if (settlement.getStatus() == Settlement.Status.APPROVED) {
      revocationRepository.save(
          SettlementApprovalRevocation.builder()
              .settlementId(settlement.getId())
              .approvedBy(settlement.getApprovedBy())
              .approvedAt(settlement.getFinalizedAt())
              .revokedAt(now)
              .revokeReason(RECALCULATED_REVOKE_REASON)
              .refundRequestId(null)
              .build());
      settlement.setApprovedBy(null);
      settlement.setFinalizedAt(null);
    }
    if (settlement.getStatus() == null) {
      settlement.setStatus(Settlement.Status.CALCULATED);
    }

    settlement = settlementRepository.saveAndFlush(settlement);
    boolean hasActiveHold =
        holdRepository.existsBySettlementIdAndStatus(
            settlement.getId(), SettlementHold.Status.ACTIVE);
    settlement.setStatus(hasActiveHold ? Settlement.Status.ON_HOLD : Settlement.Status.CALCULATED);
    if (!hasActiveHold) {
      settlement.setOnHoldReason(null);
    }
    settlement = settlementRepository.save(settlement);

    replaceSettlementLines(settlement.getId(), eventId, sessions);

    if (debtAmount > 0L) {
      upsertOrganizerDebt(
          settlement, existingDebtOpt, debtAmount, totals.organizerCancellationLiability > 0L, now);
    } else if (existingDebtOpt.isPresent()) {
      OrganizerDebt existingDebt = existingDebtOpt.get();
      if (existingDebt.getStatus() == OrganizerDebt.Status.UNPAID
          && debtPaymentRepository.findByDebtId(existingDebt.getId()).isEmpty()) {
        debtRepository.delete(existingDebt);
      }
    }

    outboxPublisher.publishSettlementCalculated(settlement, 0L);
    return Optional.of(settlement);
  }

  private boolean isLockedAgainstRecalculation(
      Settlement existing, Optional<OrganizerDebt> existingDebtOpt) {
    return isLockedByStatusOrPayout(existing) || isLockedAgainstDebt(existingDebtOpt);
  }

  private boolean isLockedAgainstRecalculationUnlocked(Settlement existing) {
    return isLockedByStatusOrPayout(existing)
        || isLockedAgainstDebt(debtRepository.findBySettlementId(existing.getId()));
  }

  private boolean isLockedByStatusOrPayout(Settlement existing) {
    return isFinalStatus(existing.getStatus())
        || payoutRepository.sumAmountBySettlementId(existing.getId()) > 0L;
  }

  private boolean isLockedAgainstDebt(Optional<OrganizerDebt> existingDebtOpt) {
    if (existingDebtOpt.isEmpty()) {
      return false;
    }
    OrganizerDebt debt = existingDebtOpt.get();
    return debt.getStatus() == OrganizerDebt.Status.PAID
        || debtPaymentRepository.existsByDebtIdAndStatus(
            debt.getId(), OrganizerDebtPayment.Status.PENDING_VERIFICATION);
  }

  private static boolean needsNames(Settlement existing) {
    return isBlank(existing.getEventNameVi())
        || isBlank(existing.getEventNameEn())
        || isBlank(existing.getOrganizerName());
  }

  private Map<UUID, SettlementFinancialFact> selectWinningFactsByOrder(
      List<SettlementFinancialFact> facts) {
    Map<UUID, SettlementFinancialFact> selected = new LinkedHashMap<>();
    for (SettlementFinancialFact fact : facts) {
      selected.merge(
          fact.getOrderId(),
          fact,
          (current, candidate) ->
              priorityOf(candidate.getFactType()) >= priorityOf(current.getFactType())
                  ? candidate
                  : current);
    }
    return selected;
  }

  private static int priorityOf(SettlementFinancialFact.Type type) {
    return switch (type) {
      case ORGANIZER_REFUND_COMPLETED -> 3;
      case SYSTEM_REFUND_COMPLETED -> 2;
      case ORDER_CANCELLED -> 1;
      case ORDER_PAID -> 0;
    };
  }

  private void replaceSettlementLines(
      UUID settlementId, UUID eventId, Map<UUID, SessionAccumulator> sessions) {
    lineRepository.deleteBySettlementId(settlementId);
    lineRepository.flush();
    List<SettlementLine> lines = new ArrayList<>();
    for (SessionAccumulator acc : sessions.values()) {
      acc.appendLines(settlementId, lines);
    }
    List<SettlementLine> ticketClassLines = ticketClassSaleLines(settlementId, eventId, sessions);
    if (!ticketClassLines.isEmpty()) {
      lines.removeIf(line -> line.getItemType() == SettlementLine.Type.TICKET_SALE);
      lines.addAll(0, ticketClassLines);
    }
    if (!lines.isEmpty()) {
      lineRepository.saveAll(lines);
    }
  }

  /**
   * Splits ticket sales by ticket class from the per-class sales read model, which ORDER_PAID items
   * and buyer cancellations feed. Facts carry no ticket class, and the read model is per event and
   * keeps the price actually paid, so the split is used only when it adds up exactly to the gross
   * ticket sales of the facts; otherwise the per-session lines stay. Sessions are kept on the lines
   * only when the event sold a single session.
   */
  private List<SettlementLine> ticketClassSaleLines(
      UUID settlementId, UUID eventId, Map<UUID, SessionAccumulator> sessions) {
    long ticketSaleTotal = 0L;
    for (SessionAccumulator acc : sessions.values()) {
      ticketSaleTotal += acc.ticketSale;
    }
    if (ticketSaleTotal <= 0L) {
      return List.of();
    }
    Map<UUID, TicketClassTotals> byClass = new LinkedHashMap<>();
    for (EventSalesDaily row :
        eventSalesDailyRepository.findByIdEventIdOrderByIdSalesDateAscIdTicketClassIdAsc(eventId)) {
      byClass
          .computeIfAbsent(row.getId().getTicketClassId(), ignored -> new TicketClassTotals())
          .accept(row);
    }
    SessionAccumulator onlySession =
        sessions.size() == 1 ? sessions.values().iterator().next() : null;
    List<SettlementLine> lines = new ArrayList<>();
    long splitTotal = 0L;
    for (Map.Entry<UUID, TicketClassTotals> entry : byClass.entrySet()) {
      TicketClassTotals totals = entry.getValue();
      int quantity = totals.sold - totals.refunded;
      if (totals.sold <= 0 || quantity < 0 || totals.gross % totals.sold != 0L) {
        return List.of();
      }
      if (quantity == 0) {
        continue;
      }
      long unitPrice = totals.gross / totals.sold;
      long amount = unitPrice * quantity;
      splitTotal += amount;
      lines.add(
          SettlementLine.builder()
              .settlementId(settlementId)
              .itemType(SettlementLine.Type.TICKET_SALE)
              .sessionId(onlySession == null ? null : onlySession.sessionId)
              .sessionName(onlySession == null ? null : onlySession.sessionName)
              .sessionStartAt(onlySession == null ? null : onlySession.sessionStartAt)
              .ticketClassId(entry.getKey())
              .ticketClassName(totals.name)
              .quantity(quantity)
              .unitPrice(unitPrice)
              .amount(amount)
              .currency(currencyOf(totals.currency))
              .description("Gross ticket sales by ticket class")
              .build());
    }
    return splitTotal == ticketSaleTotal ? lines : List.of();
  }

  private static final class TicketClassTotals {
    private String name;
    private String currency;
    private int sold;
    private int refunded;
    private long gross;

    private void accept(EventSalesDaily row) {
      if (row.getTicketClassName() != null && !row.getTicketClassName().isBlank()) {
        name = row.getTicketClassName();
      }
      if (row.getCurrency() != null && !row.getCurrency().isBlank()) {
        currency = row.getCurrency();
      }
      sold += row.getTicketsSold() == null ? 0 : row.getTicketsSold();
      refunded += row.getTicketsRefunded() == null ? 0 : row.getTicketsRefunded();
      gross += row.getGrossAmount() == null ? 0L : row.getGrossAmount();
    }
  }

  private void upsertOrganizerDebt(
      Settlement settlement,
      Optional<OrganizerDebt> existingOpt,
      long debtAmount,
      boolean hasOrganizerCancellationLiability,
      Instant now) {
    OrganizerDebt.Reason reason =
        hasOrganizerCancellationLiability
            ? OrganizerDebt.Reason.EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION
            : OrganizerDebt.Reason.BUYER_CANCELLATION_FEE_SHORTFALL;

    if (existingOpt.isEmpty()) {
      OrganizerDebt created =
          debtRepository.save(
              OrganizerDebt.builder()
                  .settlementId(settlement.getId())
                  .orgId(settlement.getOrgId())
                  .eventId(settlement.getEventId())
                  .amount(debtAmount)
                  .currency(settlement.getCurrency())
                  .reason(reason)
                  .status(OrganizerDebt.Status.UNPAID)
                  .createdAt(now)
                  .build());
      outboxPublisher.publishOrganizerDebtCreated(created);
      return;
    }

    OrganizerDebt existing = existingOpt.get();
    if (existing.getStatus() == OrganizerDebt.Status.UNPAID) {
      existing.setAmount(debtAmount);
      existing.setReason(reason);
      debtRepository.save(existing);
    }
  }

  private static String currencyOf(String currency) {
    return currency == null || currency.isBlank() ? DEFAULT_CURRENCY : currency;
  }

  private static boolean isBlank(String value) {
    return value == null || value.isBlank();
  }

  private static boolean isFinalStatus(Settlement.Status status) {
    return status == Settlement.Status.PARTIALLY_PAID
        || status == Settlement.Status.PAID
        || status == Settlement.Status.CANCELLED;
  }

  private static final class EventTotals {
    private UUID orgId;
    private String currency = DEFAULT_CURRENCY;
    private long gross;
    private long organizerDiscount;
    private long platformDiscount;
    private long platformSubsidy;
    private long platformFee;
    private long gatewayPaymentFee;
    private long gatewayRefundFee;
    private long refunded;
    private long organizerReceivable;
    private long organizerLiability;
    private long organizerCancellationLiability;

    private void accept(SettlementFinancialFact fact) {
      if (orgId == null) {
        orgId = fact.getOrgId();
      }
      if (fact.getCurrency() != null && !fact.getCurrency().isBlank()) {
        currency = fact.getCurrency();
      }

      switch (fact.getFactType()) {
        case ORDER_PAID -> {
          gross += fact.getGrossAmount();
          organizerDiscount += fact.getOrganizerDiscountAmount();
          platformDiscount += fact.getPlatformDiscountAmount();
          platformSubsidy += fact.getPlatformSubsidyAmount();
          platformFee += fact.getPlatformFeeAmount();
          gatewayPaymentFee += fact.getGatewayPaymentFeeAmount();
          long base = fact.getPayableAmount() + fact.getPlatformDiscountAmount();
          long totalFee = fact.getPlatformFeeAmount() + fact.getGatewayPaymentFeeAmount();
          organizerReceivable += Math.max(base - totalFee, 0L);
          organizerLiability += Math.max(totalFee - base, 0L);
        }
        case ORDER_CANCELLED -> {
          gross += fact.getGrossAmount();
          organizerDiscount += fact.getOrganizerDiscountAmount();
          platformDiscount += fact.getPlatformDiscountAmount();
          refunded += fact.getRefundedAmount();
          platformFee += fact.getPlatformFeeAmount();
          gatewayPaymentFee += fact.getGatewayPaymentFeeAmount();
          gatewayRefundFee += fact.getGatewayRefundFeeAmount();
          long base = fact.getRetainedAmount();
          long totalFee =
              fact.getPlatformFeeAmount()
                  + fact.getGatewayPaymentFeeAmount()
                  + fact.getGatewayRefundFeeAmount();
          organizerReceivable += Math.max(base - totalFee, 0L);
          organizerLiability += Math.max(totalFee - base, 0L);
        }
        case ORGANIZER_REFUND_COMPLETED -> {
          gross += fact.getGrossAmount();
          organizerDiscount += fact.getOrganizerDiscountAmount();
          platformDiscount += fact.getPlatformDiscountAmount();
          refunded += fact.getRefundedAmount();
          gatewayPaymentFee += fact.getGatewayPaymentFeeAmount();
          gatewayRefundFee += fact.getGatewayRefundFeeAmount();
          long orderLiability =
              fact.getGatewayPaymentFeeAmount() + fact.getGatewayRefundFeeAmount();
          organizerLiability += orderLiability;
          organizerCancellationLiability += orderLiability;
        }
        case SYSTEM_REFUND_COMPLETED -> {}
      }
    }
  }

  private static final class SessionAccumulator {
    private final UUID sessionId;
    private final String sessionName;
    private final Instant sessionStartAt;
    private final String currency;
    private long ticketSale;
    private long organizerDiscount;
    private long platformDiscount;
    private long platformSubsidy;
    private long buyerRetention;
    private long platformFee;
    private long gatewayPaymentFee;
    private long gatewayRefundFee;
    private long refundToBuyer;
    private long organizerCancellationLiability;

    private SessionAccumulator(
        UUID sessionId, String sessionName, Instant sessionStartAt, String currency) {
      this.sessionId = sessionId;
      this.sessionName = sessionName;
      this.sessionStartAt = sessionStartAt;
      this.currency = currency;
    }

    private void accept(SettlementFinancialFact fact) {
      switch (fact.getFactType()) {
        case ORDER_PAID -> {
          ticketSale += fact.getGrossAmount();
          organizerDiscount += fact.getOrganizerDiscountAmount();
          platformDiscount += fact.getPlatformDiscountAmount();
          platformSubsidy += fact.getPlatformDiscountAmount();
          platformFee += fact.getPlatformFeeAmount();
          gatewayPaymentFee += fact.getGatewayPaymentFeeAmount();
        }
        case ORDER_CANCELLED -> {
          buyerRetention += fact.getRetainedAmount();
          platformFee += fact.getPlatformFeeAmount();
          gatewayPaymentFee += fact.getGatewayPaymentFeeAmount();
          gatewayRefundFee += fact.getGatewayRefundFeeAmount();
        }
        case ORGANIZER_REFUND_COMPLETED -> {
          ticketSale += fact.getGrossAmount();
          organizerDiscount += fact.getOrganizerDiscountAmount();
          platformDiscount += fact.getPlatformDiscountAmount();
          refundToBuyer += fact.getRefundedAmount();
          organizerCancellationLiability +=
              fact.getGatewayPaymentFeeAmount() + fact.getGatewayRefundFeeAmount();
        }
        case SYSTEM_REFUND_COMPLETED -> {}
      }
    }

    private void appendLines(UUID settlementId, List<SettlementLine> target) {
      addIfNonZero(
          target, settlementId, SettlementLine.Type.TICKET_SALE, ticketSale, "Gross ticket sales");
      addIfNonZero(
          target,
          settlementId,
          SettlementLine.Type.ORGANIZER_FUNDED_DISCOUNT,
          -organizerDiscount,
          "Organizer funded voucher discounts");
      addIfNonZero(
          target,
          settlementId,
          SettlementLine.Type.PLATFORM_FUNDED_DISCOUNT,
          -platformDiscount,
          "Platform funded voucher discounts");
      addIfNonZero(
          target,
          settlementId,
          SettlementLine.Type.PLATFORM_MARKETING_SUBSIDY,
          platformSubsidy,
          "Platform marketing subsidy");
      addIfNonZero(
          target,
          settlementId,
          SettlementLine.Type.BUYER_CANCELLATION_RETENTION,
          buyerRetention,
          "Retained amount from buyer cancellations");
      addIfNonZero(
          target, settlementId, SettlementLine.Type.PLATFORM_FEE, -platformFee, "Platform fee");
      addIfNonZero(
          target,
          settlementId,
          SettlementLine.Type.GATEWAY_PAYMENT_FEE,
          -gatewayPaymentFee,
          "Payment gateway fee");
      addIfNonZero(
          target,
          settlementId,
          SettlementLine.Type.GATEWAY_REFUND_FEE,
          -gatewayRefundFee,
          "Refund gateway fee");
      addIfNonZero(
          target,
          settlementId,
          SettlementLine.Type.REFUND_TO_BUYER,
          -refundToBuyer,
          "Total refunded to buyers");
      addIfNonZero(
          target,
          settlementId,
          SettlementLine.Type.ORGANIZER_CANCELLATION_LIABILITY,
          -organizerCancellationLiability,
          "Organizer refund gateway fee liability");
    }

    private void addIfNonZero(
        List<SettlementLine> target,
        UUID settlementId,
        SettlementLine.Type type,
        long amount,
        String description) {
      if (amount == 0L) {
        return;
      }
      target.add(
          SettlementLine.builder()
              .settlementId(settlementId)
              .itemType(type)
              .sessionId(sessionId)
              .sessionName(sessionName)
              .sessionStartAt(sessionStartAt)
              .amount(amount)
              .currency(currency)
              .description(description)
              .build());
    }
  }
}
