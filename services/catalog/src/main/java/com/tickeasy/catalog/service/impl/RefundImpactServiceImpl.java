package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.grpc.BookingRefundImpactAdapter;
import com.tickeasy.catalog.grpc.BookingRefundImpactAdapter.SessionSales;
import com.tickeasy.catalog.grpc.SettlementHoldAdapter;
import com.tickeasy.catalog.model.dto.refund.RefundImpactQuery;
import com.tickeasy.catalog.model.dto.refund.RefundImpactResponse;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.model.entity.RefundRequestSessionClaim;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.repository.RefundRequestSessionClaimRepository;
import com.tickeasy.catalog.service.RefundImpactService;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.RefundScopeResolver;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

@Service
@RequiredArgsConstructor
@Slf4j
public class RefundImpactServiceImpl implements RefundImpactService {

  static final String FINANCE_DEFAULTS_KEY = "FINANCE_DEFAULTS";
  private static final long BASIS_POINTS = 10_000L;
  private static final String DEFAULT_CURRENCY = "VND";

  private final EventAccessLoader eventAccessLoader;
  private final RefundScopeResolver scopeResolver;
  private final PlatformConfigRepository platformConfigs;
  private final RefundRequestSessionClaimRepository claims;
  private final BookingRefundImpactAdapter bookingAdapter;
  private final SettlementHoldAdapter settlementHoldAdapter;

  @Override
  public RefundImpactResponse getRefundImpact(
      UUID organizationId, UUID actorId, UUID eventId, RefundImpactQuery query) {
    eventAccessLoader.load(organizationId, actorId, eventId, false);
    List<String> requested = query == null ? null : query.getSessionIds();
    List<EventSession> sessions =
        requested == null || requested.isEmpty()
            ? scopeResolver.allSessions(eventId)
            : scopeResolver.selectedSessions(eventId, requested);
    PlatformConfig finance = requireFinanceConfig();
    int paymentRateBp = finance.getGatewayPaymentFeeRateBp();
    int refundRateBp = finance.getGatewayRefundFeeRateBp();

    List<String> sessionIds = sessions.stream().map(EventSession::getId).toList();
    Map<String, SessionSales> sales = bookingAdapter.findSessionSales(eventId, sessionIds);
    Map<String, UUID> claimedBy =
        claims.findAllById(sessionIds).stream()
            .collect(
                Collectors.toMap(
                    RefundRequestSessionClaim::getSessionId,
                    RefundRequestSessionClaim::getRefundRequestId));

    List<EventSession> ordered =
        sessions.stream()
            .sorted(
                Comparator.comparing(
                        EventSession::getStartsAt, Comparator.nullsLast(Comparator.naturalOrder()))
                    .thenComparing(
                        EventSession::getSessionNo,
                        Comparator.nullsLast(Comparator.naturalOrder())))
            .toList();
    List<RefundImpactResponse.SessionImpact> impacts = new ArrayList<>();
    for (EventSession session : ordered) {
      impacts.add(
          toImpact(
              session,
              sales.getOrDefault(session.getId(), SessionSales.EMPTY),
              claimedBy.get(session.getId()),
              paymentRateBp,
              refundRateBp));
    }

    return new RefundImpactResponse(
        eventId,
        finance.getCurrency() == null ? DEFAULT_CURRENCY : finance.getCurrency(),
        new RefundImpactResponse.FeeRates(
            paymentRateBp, refundRateBp, finance.getFinanceConfigVersion()),
        impacts,
        sum(impacts),
        readSettlement(organizationId, eventId));
  }

  private RefundImpactResponse.SessionImpact toImpact(
      EventSession session,
      SessionSales sales,
      UUID claimedByRequestId,
      int paymentRateBp,
      int refundRateBp) {
    // Buyers are refunded what they paid minus what a buyer cancellation already returned.
    long refundAmount = Math.max(0, sales.paidAmount() - sales.refundedAmount());
    long paymentFee = applyRate(sales.paidAmount(), paymentRateBp);
    long refundFee = applyRate(refundAmount, refundRateBp);
    return new RefundImpactResponse.SessionImpact(
        session.getId(),
        session.getSessionNo(),
        session.getStartsAt(),
        session.getEndsAt(),
        session.getStatus(),
        claimedByRequestId,
        sales.orderCount(),
        sales.ticketCount(),
        sales.paidAmount(),
        sales.refundedAmount(),
        refundAmount,
        sales.platformFeeAmount(),
        paymentFee,
        refundFee,
        paymentFee + refundFee);
  }

  private RefundImpactResponse.Totals sum(List<RefundImpactResponse.SessionImpact> impacts) {
    long orders = 0;
    long tickets = 0;
    long paid = 0;
    long refunded = 0;
    long refund = 0;
    long platformFee = 0;
    long paymentFee = 0;
    long refundFee = 0;
    for (RefundImpactResponse.SessionImpact impact : impacts) {
      orders += impact.orderCount();
      tickets += impact.ticketCount();
      paid += impact.paidAmount();
      refunded += impact.alreadyRefundedAmount();
      refund += impact.refundAmount();
      platformFee += impact.waivedPlatformFeeAmount();
      paymentFee += impact.estimatedGatewayPaymentFeeAmount();
      refundFee += impact.estimatedGatewayRefundFeeAmount();
    }
    return new RefundImpactResponse.Totals(
        impacts.size(),
        orders,
        tickets,
        paid,
        refunded,
        refund,
        platformFee,
        paymentFee,
        refundFee,
        paymentFee + refundFee);
  }

  /** Settlement state is advisory here; the submission checks it again and fails closed. */
  private RefundImpactResponse.Settlement readSettlement(UUID organizationId, UUID eventId) {
    try {
      SettlementHoldAdapter.Eligibility eligibility =
          settlementHoldAdapter.checkRefundEligibility(organizationId, eventId);
      return new RefundImpactResponse.Settlement(
          eligibility.settlementExists(),
          eligibility.settlementId(),
          eligibility.settlementStatus(),
          eligibility.paidAmount(),
          eligibility.refundAllowed());
    } catch (BusinessException exception) {
      log.warn("Settlement state of event {} omitted from refund impact", eventId, exception);
      return null;
    }
  }

  private PlatformConfig requireFinanceConfig() {
    PlatformConfig config = platformConfigs.findByKey(FINANCE_DEFAULTS_KEY).orElse(null);
    if (config == null
        || config.getGatewayPaymentFeeRateBp() == null
        || config.getGatewayRefundFeeRateBp() == null) {
      throw new EventException(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE);
    }
    return config;
  }

  /** Rounds half up, as fees are charged in whole currency units. */
  static long applyRate(long amount, int rateBp) {
    return (amount * rateBp + BASIS_POINTS / 2) / BASIS_POINTS;
  }
}
