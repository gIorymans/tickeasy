package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.AdminChangeRequestListQuery;
import com.tickeasy.catalog.model.dto.event.ApproveChangeRequest;
import com.tickeasy.catalog.model.dto.event.CreateEventChangeRequest;
import com.tickeasy.catalog.model.dto.event.EventChangeRequestResponse;
import com.tickeasy.catalog.model.dto.event.RejectChangeRequest;
import com.tickeasy.common.dto.PageResponse;
import java.util.List;
import java.util.UUID;

/**
 * Service interface for managing event change requests by organizers and platform administrators.
 */
public interface EventChangeRequestService {

  /** Submits a change request for an approved or published event. */
  EventChangeRequestResponse create(
      UUID organizationId, UUID actorId, UUID eventId, CreateEventChangeRequest request);

  /** Lists all change requests for a given event, newest first. */
  List<EventChangeRequestResponse> listForOrganizer(
      UUID organizationId, UUID actorId, UUID eventId);

  /** Retrieves detailed information for a specific change request of an event. */
  EventChangeRequestResponse getDetailForOrganizer(
      UUID organizationId, UUID actorId, UUID eventId, String requestId);

  /** Cancels a pending change request before an administrator claims it. */
  EventChangeRequestResponse cancel(
      UUID organizationId, UUID actorId, UUID eventId, String requestId);

  /** Lists and filters change requests across the platform for administrators. */
  PageResponse<EventChangeRequestResponse> listForAdmin(
      UUID adminId, AdminChangeRequestListQuery query);

  /** Retrieves detailed information for a change request for administrator review. */
  EventChangeRequestResponse getDetailForAdmin(String requestId);

  /** Claims a pending change request for review, moving it to IN_REVIEW. */
  EventChangeRequestResponse claim(UUID adminId, String requestId);

  /**
   * Approves a claimed change request, applying changes to the event and publishing outbox event.
   */
  EventChangeRequestResponse approve(UUID adminId, String requestId, ApproveChangeRequest request);

  /** Rejects a claimed change request with a mandatory reason. */
  EventChangeRequestResponse reject(UUID adminId, String requestId, RejectChangeRequest request);
}
