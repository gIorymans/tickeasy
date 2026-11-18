package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.ContentRemovalRequest;
import com.tickeasy.catalog.model.dto.event.ContentRemovalResponse;
import com.tickeasy.catalog.model.dto.event.SalesPauseRequest;
import com.tickeasy.catalog.model.dto.event.SalesPauseStateResponse;
import com.tickeasy.common.enums.UserRole;
import java.util.UUID;

/** Service for managing emergency event sales pause, sales resume, and content moderation. */
public interface SalesPauseAndModerationService {

  /** Pauses ticket sales of an approved or published event on behalf of the organization. */
  SalesPauseStateResponse pauseByOrganization(
      UUID organizationId,
      UUID actorId,
      UserRole actorRole,
      UUID eventId,
      SalesPauseRequest request);

  /** Pauses ticket sales of an approved or published event on behalf of the organization. */
  default SalesPauseStateResponse pauseByOrganization(
      UUID organizationId, UUID actorId, UUID eventId, SalesPauseRequest request) {
    return pauseByOrganization(organizationId, actorId, UserRole.ORG_MANAGER, eventId, request);
  }

  /** Resumes ticket sales of an event previously paused by the organization. */
  SalesPauseStateResponse resumeByOrganization(
      UUID organizationId, UUID actorId, UserRole actorRole, UUID eventId);

  /** Resumes ticket sales of an event previously paused by the organization. */
  default SalesPauseStateResponse resumeByOrganization(
      UUID organizationId, UUID actorId, UUID eventId) {
    return resumeByOrganization(organizationId, actorId, UserRole.ORG_MANAGER, eventId);
  }

  /** Pauses ticket sales of an event on behalf of a platform administrator. */
  SalesPauseStateResponse pauseByAdmin(UUID adminId, UUID eventId, SalesPauseRequest request);

  /** Resumes ticket sales of a paused event on behalf of a platform administrator. */
  SalesPauseStateResponse resumeByAdmin(UUID adminId, UUID eventId);

  /** Removes violating content fields from an event and records moderation history. */
  ContentRemovalResponse removeContent(UUID adminId, UUID eventId, ContentRemovalRequest request);
}
