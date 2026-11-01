package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.model.dto.event.SalesPolicyResponse;
import com.tickeasy.catalog.model.dto.event.UpdateSalesPolicyRequest;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.mapper.SalesPolicyMapper;
import com.tickeasy.catalog.service.SalesPolicyService;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.EventEditPolicy;
import com.tickeasy.catalog.service.support.GuardedEventWriter;
import java.time.Instant;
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

  /** Returns the stored policy for any role that can read the event. */
  @Override
  public SalesPolicyResponse get(UUID organizationId, UUID actorId, UUID eventId) {
    Event event = loader.load(organizationId, actorId, eventId, false);
    return mapper.toResponse(event.getSalesPolicy(), event.getSaleStartAt(), event.getSaleEndAt());
  }

  /** Replaces the policy; all three fields are required and the limit may be null. */
  @Override
  public SalesPolicyResponse put(
      UUID organizationId, UUID actorId, UUID eventId, UpdateSalesPolicyRequest request) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    editPolicy.requireContentEditable(event);
    Event.SalesPolicy policy =
        new Event.SalesPolicy(
            request.maxTicketsPerAccount(),
            request.waitingRoomEnabled(),
            request.recipientIdentityRequired());
    // Clients that do not manage the sale window omit it; the stored window then stays as it is.
    boolean keepWindow = request.saleStartAt() == null;
    Instant saleStartAt = keepWindow ? event.getSaleStartAt() : request.saleStartAt();
    Instant saleEndAt = keepWindow ? event.getSaleEndAt() : request.saleEndAt();
    writer.updateSalesPolicy(event, policy, saleStartAt, saleEndAt);
    return mapper.toResponse(policy, saleStartAt, saleEndAt);
  }
}
