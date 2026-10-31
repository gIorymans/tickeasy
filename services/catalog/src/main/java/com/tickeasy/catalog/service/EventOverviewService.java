package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.EventOverviewResponse;
import java.util.UUID;

/** Read model of the event overview tab. */
public interface EventOverviewService {
  /** Builds the overview of an event the actor can access in the organization. */
  EventOverviewResponse get(UUID organizationId, UUID actorId, UUID eventId);
}
