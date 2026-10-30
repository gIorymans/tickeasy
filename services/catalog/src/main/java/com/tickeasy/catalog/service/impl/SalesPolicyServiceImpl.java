package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.model.dto.event.SalesPolicyResponse;
import com.tickeasy.catalog.model.dto.event.UpdateSalesPolicyRequest;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.mapper.SalesPolicyMapper;
import com.tickeasy.catalog.service.SalesPolicyService;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.EventEditPolicy;
import com.tickeasy.catalog.service.support.GuardedEventWriter;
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
    return mapper.toResponse(loader.load(organizationId, actorId, eventId, false).getSalesPolicy());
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
    writer.updateSalesPolicy(event, policy);
    return mapper.toResponse(policy);
  }
}
