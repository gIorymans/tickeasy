package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.FeePreviewResponse;
import java.util.UUID;

/** Estimates platform fee, gateway fee and organizer proceeds per ticket price. */
public interface FeePreviewService {
  /** Returns the estimate for every ticket type; restricted to organization managers. */
  FeePreviewResponse preview(UUID organizationId, UUID actorId, UUID eventId);
}
