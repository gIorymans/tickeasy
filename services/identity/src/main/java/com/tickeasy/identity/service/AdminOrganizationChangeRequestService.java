package com.tickeasy.identity.service;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.identity.model.dto.request.AdminOrganizationChangeRequestQuery;
import com.tickeasy.identity.model.dto.request.CreateOrganizationChangeRejectionRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizationChangeSupplementRequest;
import com.tickeasy.identity.model.dto.response.AdminOrganizationChangeRequestDetailResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizationChangeRequestSummaryResponse;
import java.util.UUID;

/**
 * Platform staff review of legal and payout change requests of active organizations
 * (account-authorization-business.md 3.5, reviewed with the criteria of 3.2-3.4).
 *
 * <p>Review state machine: PENDING -claim-> REVIEWING -release-> PENDING; REVIEWING -approve->
 * APPROVED, -supplement request-> NEED_INFO, -reject-> REJECTED. Only the staff member holding the
 * claim may release or decide. Every action requires active platform staff. The organization keeps
 * its current legal data until an approval. Closure requests are not handled here.
 */
public interface AdminOrganizationChangeRequestService {

  PageResponse<AdminOrganizationChangeRequestSummaryResponse> listChangeRequests(
      UUID staffAccountId, AdminOrganizationChangeRequestQuery query, PageRequest pageRequest);

  AdminOrganizationChangeRequestDetailResponse getChangeRequest(
      UUID staffAccountId, UUID changeRequestId);

  /**
   * Takes a PENDING request for review. Concurrent claims are settled by the optimistic lock on
   * {@code organization_change_requests.version}: exactly one succeeds, the others get {@code
   * ADMIN_ORG_CHANGE_ALREADY_CLAIMED}. Claiming a request the caller already holds is a no-op.
   */
  AdminOrganizationChangeRequestSummaryResponse claim(UUID staffAccountId, UUID changeRequestId);

  /** Returns a claimed request to the queue; its SLA keeps counting from submission. */
  AdminOrganizationChangeRequestSummaryResponse release(UUID staffAccountId, UUID changeRequestId);

  /**
   * Applies the proposed legal data to the organization and writes the
   * ORGANIZATION_LEGAL_CHANGE_APPROVED outbox event, all in one transaction. Refused when the
   * requester is no longer the organization's active representative.
   */
  AdminOrganizationChangeRequestSummaryResponse approve(UUID staffAccountId, UUID changeRequestId);

  /** Moves the request to NEED_INFO with the fields the representative must fix or explain. */
  AdminOrganizationChangeRequestSummaryResponse requestSupplement(
      UUID staffAccountId, UUID changeRequestId, CreateOrganizationChangeSupplementRequest request);

  /** Ends the request as REJECTED with a catalog reason; the current legal data stays. */
  AdminOrganizationChangeRequestSummaryResponse reject(
      UUID staffAccountId, UUID changeRequestId, CreateOrganizationChangeRejectionRequest request);
}
