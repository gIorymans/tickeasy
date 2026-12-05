package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.SalesPolicyResponse;
import com.tickeasy.catalog.model.dto.event.UpdateSalesPolicyRequest;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.mapper.SalesPolicyMapper;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.service.SalesPolicyService;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.EventEditPolicy;
import com.tickeasy.catalog.service.support.GuardedEventWriter;
import com.tickeasy.catalog.service.support.PlatformTicketLimit;
import com.tickeasy.catalog.service.support.TicketTypeRules;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

/** Sales policy is one embedded object replaced atomically under the event revision guard. */
@Service
@RequiredArgsConstructor
public class SalesPolicyServiceImpl implements SalesPolicyService {
  private final EventAccessLoader loader;
  private final EventEditPolicy editPolicy;
  private final GuardedEventWriter writer;
  private final SalesPolicyMapper mapper;
  private final PlatformConfigRepository platformConfigRepository;

  /** Returns the stored policy for any role that can read the event. */
  @Override
  public SalesPolicyResponse get(UUID organizationId, UUID actorId, UUID eventId) {
    Event event = loader.load(organizationId, actorId, eventId, false);
    return mapper.toResponse(
        event.getSalesPolicy(),
        event.getSaleStartAt(),
        event.getSaleEndAt(),
        PlatformTicketLimit.current(platformConfigRepository));
  }

  /** Replaces the policy; all three fields are required and the limit may be null. */
  @Override
  public SalesPolicyResponse put(
      UUID organizationId, UUID actorId, UUID eventId, UpdateSalesPolicyRequest request) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    editPolicy.requireContentEditable(event);
    int platformLimit = PlatformTicketLimit.current(platformConfigRepository);
    if (request.maxTicketsPerAccount() != null && request.maxTicketsPerAccount() > platformLimit) {
      throw new EventException(ErrorCode.CATALOG_SALES_POLICY_MAX_TICKETS_INVALID);
    }
    Event.SalesPolicy policy =
        new Event.SalesPolicy(
            request.maxTicketsPerAccount(),
            request.waitingRoomEnabled(),
            request.recipientIdentityRequired());
    // Clients that do not manage the sale window omit it; the stored window then stays as it is.
    boolean keepWindow = request.saleStartAt() == null;
    Instant saleStartAt = keepWindow ? event.getSaleStartAt() : request.saleStartAt();
    Instant saleEndAt = keepWindow ? event.getSaleEndAt() : request.saleEndAt();
    // Ticket types have no window of their own; they follow every change of the event window.
    List<Event.TicketClass> classes =
        TicketTypeRules.withSaleWindow(event.getTicketClasses(), saleStartAt, saleEndAt);
    // The per-order cap of every type follows the account limit; a group discount it would put
    // out of reach is refused rather than silently left unusable.
    if (classes != null) {
      for (Event.TicketClass ticket : classes) {
        TicketTypeRules.derivePerOrderCap(ticket, request.maxTicketsPerAccount());
        if (ticket.getGroupDiscounts() != null
            && ticket.getGroupDiscounts().stream()
                .anyMatch(discount -> !GroupDiscountServiceImpl.fits(ticket, discount))) {
          throw new EventException(
              ErrorCode.CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_EXCEEDS_ORDER_LIMIT);
        }
      }
    }
    writer.updateSalesPolicy(event, policy, saleStartAt, saleEndAt, classes);
    return mapper.toResponse(policy, saleStartAt, saleEndAt, platformLimit);
  }
}
