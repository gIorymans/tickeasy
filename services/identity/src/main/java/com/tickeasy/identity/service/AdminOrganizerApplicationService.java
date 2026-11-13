package com.tickeasy.identity.service;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.identity.model.dto.request.AdminOrganizerApplicationQuery;
import com.tickeasy.identity.model.dto.request.CreateOrganizerApplicationRejectionRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizerApplicationSupplementRequest;
import com.tickeasy.identity.model.dto.response.AdminOrganizerApplicationDetailResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizerApplicationSummaryResponse;
import java.util.UUID;

/**
 * Platform staff review of organizer applications (account-authorization-business.md 3.2-3.4).
 *
 * <p>Review state machine: PENDING -claim-> REVIEWING -release-> PENDING; REVIEWING -approve->
 * APPROVED, -supplement request-> NEED_INFO, -reject-> REJECTED. Only the staff member holding the
 * claim may release or decide. Every action requires active platform staff.
 */
public interface AdminOrganizerApplicationService {

  PageResponse<AdminOrganizerApplicationSummaryResponse> listApplications(
      UUID staffAccountId, AdminOrganizerApplicationQuery query, PageRequest pageRequest);

  AdminOrganizerApplicationDetailResponse getApplication(UUID staffAccountId, UUID applicationId);

  /**
   * Takes a PENDING application for review. Concurrent claims are settled by the optimistic lock on
   * {@code organizations.version}: exactly one succeeds, the others get {@code
   * ADMIN_ORG_APP_ALREADY_CLAIMED}. Claiming an application the caller already holds is a no-op.
   */
  AdminOrganizerApplicationSummaryResponse claim(UUID staffAccountId, UUID applicationId);

  /** Returns a claimed application to the queue; its SLA keeps counting from submission. */
  AdminOrganizerApplicationSummaryResponse release(UUID staffAccountId, UUID applicationId);

  /**
   * Activates the organization, makes the applicant its representative ORG_MANAGER and writes the
   * ORGANIZATION_APPROVED outbox event, all in one transaction.
   */
  AdminOrganizerApplicationSummaryResponse approve(UUID staffAccountId, UUID applicationId);

  /** Moves the application to NEED_INFO and unlocks only the listed fields until the deadline. */
  AdminOrganizerApplicationSummaryResponse requestSupplement(
      UUID staffAccountId, UUID applicationId, CreateOrganizerApplicationSupplementRequest request);

  /** Ends the application as REJECTED with a catalog reason; the applicant may apply again. */
  AdminOrganizerApplicationSummaryResponse reject(
      UUID staffAccountId, UUID applicationId, CreateOrganizerApplicationRejectionRequest request);
}
