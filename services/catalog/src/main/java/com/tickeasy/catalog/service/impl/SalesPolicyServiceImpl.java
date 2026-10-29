package com.tickeasy.catalog.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.SalesPolicyResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.service.SalesPolicyService;
import com.tickeasy.common.exception.ErrorCode;
import java.util.Set;
import lombok.RequiredArgsConstructor;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

/** Sales policy is one embedded object replaced atomically under the event revision guard. */
@Service
@RequiredArgsConstructor
public class SalesPolicyServiceImpl implements SalesPolicyService {
  private static final ErrorCode INVALID = ErrorCode.CATALOG_SALES_POLICY_INPUT_INVALID;
  private static final Set<String> FIELDS =
      Set.of("maxTicketsPerAccount", "waitingRoomEnabled", "recipientIdentityRequired");
  // Anti-scalping rule: booking-reservation-business limits an account to 2-4 tickets per event.
  private static final int MIN_TICKETS_PER_ACCOUNT = 2;
  private static final int MAX_TICKETS_PER_ACCOUNT = 4;
  // Sales controls are not an important change (event-management-business 1.1), so approved and
  // published events stay editable; finished or pending events are not.
  private static final Set<Event.Status> EDITABLE =
      Set.of(
          Event.Status.DRAFT, Event.Status.REJECTED, Event.Status.APPROVED, Event.Status.PUBLISHED);
  private final EventServiceSupport support;

  /** Returns the stored policy for any role that can read the event. */
  @Override
  public SalesPolicyResponse get(String org, String eventId) {
    return SalesPolicyResponse.from(support.authorized(org, eventId, false).getSalesPolicy());
  }

  /** Replaces the policy; all three fields are required and the limit may be null. */
  @Override
  public SalesPolicyResponse put(String org, String eventId, JsonNode body) {
    Event event = support.authorized(org, eventId, true);
    if (!EDITABLE.contains(event.getStatus()))
      throw new EventException(ErrorCode.CATALOG_EVENT_STATE_CONFLICT);
    JsonInput.exact(body, FIELDS, INVALID);
    JsonNode limit = body.get("maxTicketsPerAccount");
    Integer max =
        limit.isNull()
            ? null
            : (int)
                JsonInput.integer(limit, MIN_TICKETS_PER_ACCOUNT, MAX_TICKETS_PER_ACCOUNT, INVALID);
    Event.SalesPolicy policy =
        new Event.SalesPolicy(
            max,
            JsonInput.bool(body.get("waitingRoomEnabled"), INVALID),
            JsonInput.bool(body.get("recipientIdentityRequired"), INVALID));
    support.update(org, event, new Update().set("salesPolicy", policy));
    return SalesPolicyResponse.from(policy);
  }
}
