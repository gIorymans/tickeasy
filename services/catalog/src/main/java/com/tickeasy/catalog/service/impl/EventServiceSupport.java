package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.grpc.OrganizationEventAccessAdapter;
import com.tickeasy.catalog.grpc.OrganizationEventAccessAdapter.Access;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.exception.ErrorCode;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.stereotype.Component;

/** Internal ownership, authorization and optimistic revision guards shared by event commands. */
@Component
@RequiredArgsConstructor
public class EventServiceSupport {
  private final MongoTemplate mongo;
  private final OrganizationEventAccessAdapter access;

  Criteria guard(String org, Event event) {
    return owned(org)
        .and("_id")
        .is(event.getId())
        .and("revision")
        .is(event.getRevision())
        .and("status")
        .is(event.getStatus())
        .and("updatedAt")
        .is(event.getUpdatedAt())
        .and("firstApprovedAt")
        .is(event.getFirstApprovedAt())
        .and("feeLockedAt")
        .is(event.getFeeLockedAt())
        .and("approval")
        .is(event.getApproval());
  }

  Event load(String org, String eventId) {
    UUID id;
    try {
      id = UUID.fromString(eventId);
      if (!id.toString().equalsIgnoreCase(eventId)) throw new IllegalArgumentException();
    } catch (IllegalArgumentException exception) {
      throw new EventException(ErrorCode.CATALOG_EVENT_ID_INVALID);
    }
    Event event = mongo.findOne(Query.query(owned(org).and("_id").is(id)), Event.class);
    if (event == null) throw new EventException(ErrorCode.CATALOG_EVENT_NOT_FOUND);
    return event;
  }

  Criteria owned(String org) {
    return Criteria.where("orgId").is(organization(org)).and("deletedAt").is(null);
  }

  UUID organization(String value) {
    if (value == null) throw new EventException(ErrorCode.CATALOG_ORGANIZATION_REQUIRED);
    try {
      UUID id = UUID.fromString(value);
      if (!id.toString().equalsIgnoreCase(value)) throw new IllegalArgumentException();
      return id;
    } catch (IllegalArgumentException exception) {
      throw new EventException(ErrorCode.CATALOG_ORGANIZATION_ID_INVALID);
    }
  }

  Access resolve(UUID org) {
    var actor = UserContextHolder.get();
    if (actor == null || actor.getUserId() == null)
      throw new EventException(ErrorCode.UNAUTHORIZED);
    Access current = access.resolve(org, actor.getUserId());
    if (!Set.of("ORG_MANAGER", "EVENT_MANAGER", "CHECKIN_STAFF").contains(current.role())) {
      throw new EventException(ErrorCode.FORBIDDEN);
    }
    return current;
  }

  void requireWriter(Access current) {
    if (!Set.of("ORG_MANAGER", "EVENT_MANAGER").contains(current.role())) {
      throw new EventException(ErrorCode.FORBIDDEN);
    }
  }

  void requireEvent(Access current, UUID eventId, boolean write) {
    if (write) requireWriter(current);
    if (!"ORG_MANAGER".equals(current.role()) && !current.assignedEventIds().contains(eventId)) {
      throw new EventException(ErrorCode.FORBIDDEN);
    }
  }
}
