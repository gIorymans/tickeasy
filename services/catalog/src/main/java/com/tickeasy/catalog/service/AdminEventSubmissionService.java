package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.AdminEventSubmissionDetailResponse;
import com.tickeasy.catalog.model.dto.event.ApproveSubmissionRequest;
import com.tickeasy.catalog.model.dto.event.EventSubmissionResponse;
import com.tickeasy.catalog.model.dto.event.RejectSubmissionRequest;
import java.util.UUID;

/** Service interface for administrator operations on event approval submissions. */
public interface AdminEventSubmissionService {

  /**
   * Retrieves full details of an event submission for review.
   *
   * @param eventId the event identifier
   * @return detailed submission response
   */
  AdminEventSubmissionDetailResponse getDetail(UUID eventId);

  /**
   * Claims an event submission for review, moving it from PENDING to IN_REVIEW atomically.
   *
   * @param adminId the claiming administrator ID
   * @param eventId the event identifier
   * @return updated submission response
   */
  EventSubmissionResponse claim(UUID adminId, UUID eventId);

  /**
   * Releases a claimed event submission back to the PENDING queue.
   *
   * @param adminId the releasing administrator ID
   * @param eventId the event identifier
   * @return updated submission response
   */
  EventSubmissionResponse release(UUID adminId, UUID eventId);

  /**
   * Approves an event submission, locking platform fees and enqueuing an EVENT_APPROVED outbox
   * event.
   *
   * @param adminId the reviewing administrator ID
   * @param eventId the event identifier
   * @param request optional review notes
   * @return updated submission response
   */
  EventSubmissionResponse approve(UUID adminId, UUID eventId, ApproveSubmissionRequest request);

  /**
   * Rejects an event submission with a mandatory reason.
   *
   * @param adminId the reviewing administrator ID
   * @param eventId the event identifier
   * @param request mandatory rejection reason
   * @return updated submission response
   */
  EventSubmissionResponse reject(UUID adminId, UUID eventId, RejectSubmissionRequest request);
}
