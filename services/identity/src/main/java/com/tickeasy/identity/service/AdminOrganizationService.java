package com.tickeasy.identity.service;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.identity.model.dto.request.AdminOrganizationQuery;
import com.tickeasy.identity.model.dto.request.CreateOrganizationContentRemovalRequest;
import com.tickeasy.identity.model.dto.request.ReactivateOrganizationRequest;
import com.tickeasy.identity.model.dto.request.ReassignOrganizationRepresentativeRequest;
import com.tickeasy.identity.model.dto.request.SuspendOrganizationRequest;
import com.tickeasy.identity.model.dto.response.AdminOrganizationDetailResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizationMemberResponse;
import com.tickeasy.identity.model.dto.response.AdminOrganizationSummaryResponse;
import java.util.List;
import java.util.UUID;

/**
 * Platform staff management of approved organizations (account-authorization-business.md 3.5, 3.6,
 * 5.4). Every method except {@link #confirmSalesStep} requires active platform staff.
 *
 * <p>Suspension is a saga. The local step commits SUSPENDED, the suspension record, the audit entry
 * and the {@code ORGANIZATION_SUSPENDED} outbox event in one transaction. Catalog then pauses the
 * events on sale and confirms with {@code ORGANIZATION_SALES_PAUSED}, which marks the saga step
 * CONFIRMED. Reactivation mirrors it and asks Catalog to resume only what the suspension paused.
 */
public interface AdminOrganizationService {

  PageResponse<AdminOrganizationSummaryResponse> listOrganizations(
      UUID staffAccountId, AdminOrganizationQuery query, PageRequest pageRequest);

  AdminOrganizationDetailResponse getOrganization(UUID staffAccountId, UUID organizationId);

  /** Active members, the representative first. */
  List<AdminOrganizationMemberResponse> listMembers(UUID staffAccountId, UUID organizationId);

  AdminOrganizationDetailResponse suspend(
      UUID staffAccountId, UUID organizationId, SuspendOrganizationRequest request);

  AdminOrganizationDetailResponse reactivate(
      UUID staffAccountId, UUID organizationId, ReactivateOrganizationRequest request);

  AdminOrganizationDetailResponse reassignRepresentative(
      UUID staffAccountId, UUID organizationId, ReassignOrganizationRepresentativeRequest request);

  AdminOrganizationDetailResponse removeContent(
      UUID staffAccountId, UUID organizationId, CreateOrganizationContentRemovalRequest request);

  /**
   * Applies the confirmation Catalog sent for a suspension step. Unknown suspensions are ignored.
   *
   * @param resume true for the resume step of a reactivation, false for the pause step
   */
  void confirmSalesStep(UUID suspensionId, boolean resume, int affectedEventCount);
}
