package com.tickeasy.identity.service;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.dto.PageResponse;
import com.tickeasy.identity.model.dto.request.CreateOrganizationInvitationRequest;
import com.tickeasy.identity.model.dto.request.RevokeOrganizationInvitationsRequest;
import com.tickeasy.identity.model.dto.response.InvitationAcceptanceResponse;
import com.tickeasy.identity.model.dto.response.InvitationDetailResponse;
import com.tickeasy.identity.model.dto.response.OrganizationInvitationResponse;
import com.tickeasy.identity.model.dto.response.RevokeOrganizationInvitationsResponse;
import com.tickeasy.identity.model.enums.OrganizationInvitationStatus;
import java.util.UUID;

public interface OrganizationInvitationService {

  PageResponse<OrganizationInvitationResponse> listInvitations(
      UUID accountId, OrganizationInvitationStatus status, PageRequest pageRequest);

  OrganizationInvitationResponse createInvitation(
      UUID accountId, CreateOrganizationInvitationRequest request);

  OrganizationInvitationResponse resendInvitation(UUID accountId, UUID invitationId);

  OrganizationInvitationResponse revokeInvitation(UUID accountId, UUID invitationId);

  RevokeOrganizationInvitationsResponse revokeInvitations(
      UUID accountId, RevokeOrganizationInvitationsRequest request);

  InvitationDetailResponse getInvitation(String invitationToken);

  InvitationAcceptanceResponse acceptInvitation(UUID accountId, String invitationToken);

  InvitationDetailResponse rejectInvitation(UUID accountId, String invitationToken);
}
