package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.AdminEventSubmissionSummaryResponse;
import com.tickeasy.catalog.model.dto.event.AdminSubmissionListQuery;
import com.tickeasy.catalog.model.dto.event.EventSubmissionResponse;
import com.tickeasy.common.dto.PageResponse;
import java.util.UUID;

/** Manages organizer event submissions and administrator review queue queries. */
public interface EventSubmissionService {

  /** Submits a draft or rejected event for administrator approval review. */
  EventSubmissionResponse submit(UUID organizationId, UUID actorId, UUID eventId);

  /** Cancels a pending approval submission and reverts the event to draft. */
  EventSubmissionResponse cancelSubmission(UUID organizationId, UUID actorId, UUID eventId);

  /** Retrieves the current submission and approval status of an event. */
  EventSubmissionResponse getCurrentSubmission(UUID organizationId, UUID actorId, UUID eventId);

  /** Lists events in the administrator review queue matching the query criteria. */
  PageResponse<AdminEventSubmissionSummaryResponse> listAdminSubmissions(
      UUID adminId, AdminSubmissionListQuery query);
}
