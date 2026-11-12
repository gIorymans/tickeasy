package com.tickeasy.identity.model.mapper;

import com.tickeasy.identity.model.dto.request.UpdateOrganizationProfileRequest;
import com.tickeasy.identity.model.dto.response.CurrentMembershipResponse;
import com.tickeasy.identity.model.dto.response.CurrentOrganizationResponse;
import com.tickeasy.identity.model.dto.response.OrganizationMemberResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import java.util.List;
import java.util.UUID;
import org.mapstruct.Builder;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;

@Mapper(componentModel = "spring", builder = @Builder(disableBuilder = true))
public interface OrganizationMapper {

  @Mapping(target = "membershipId", source = "membership.id")
  @Mapping(target = "organizationId", source = "organization.id")
  @Mapping(target = "organizationName", source = "organization.displayName")
  @Mapping(
      target = "organizationStatus",
      expression =
          "java(organization.getStatus() != null ? organization.getStatus().name() : null)")
  @Mapping(target = "roleCode", source = "role.code")
  @Mapping(target = "roleName", source = "role.name")
  @Mapping(target = "representative", source = "membership.representative")
  @Mapping(target = "permissions", source = "permissions")
  @Mapping(target = "joinedAt", source = "membership.joinedAt")
  CurrentMembershipResponse toCurrentMembershipResponse(
      OrganizationMembership membership,
      Organization organization,
      Role role,
      List<String> permissions);

  @Mapping(target = "id", source = "organization.id")
  @Mapping(target = "displayName", source = "organization.displayName")
  @Mapping(target = "logoKey", source = "organization.logoKey")
  @Mapping(target = "logoUrl", source = "logoUrl")
  @Mapping(target = "description", source = "organization.description")
  @Mapping(target = "orgType", source = "organization.orgType")
  @Mapping(target = "contactEmail", source = "organization.contactEmail")
  @Mapping(target = "contactPhone", source = "organization.contactPhone")
  @Mapping(target = "status", source = "organization.status")
  @Mapping(target = "verificationStatus", source = "organization.verificationStatus")
  @Mapping(target = "createdAt", source = "organization.createdAt")
  CurrentOrganizationResponse toCurrentOrganizationResponse(
      Organization organization, String logoUrl);

  @Mapping(target = "membershipId", source = "membership.id")
  @Mapping(target = "accountId", source = "account.id")
  @Mapping(target = "fullName", source = "account.fullName")
  @Mapping(target = "email", source = "account.email")
  @Mapping(target = "avatarUrl", source = "avatarUrl")
  @Mapping(target = "roleCode", source = "role.code")
  @Mapping(target = "representative", source = "membership.representative")
  @Mapping(target = "status", source = "membership.status")
  @Mapping(target = "joinedAt", source = "membership.joinedAt")
  @Mapping(target = "leftAt", source = "membership.leftAt")
  @Mapping(target = "eventIds", source = "eventIds")
  OrganizationMemberResponse toOrganizationMemberResponse(
      OrganizationMembership membership,
      Account account,
      Role role,
      String avatarUrl,
      List<UUID> eventIds);

  default void updateProfile(
      UpdateOrganizationProfileRequest request, @MappingTarget Organization organization) {
    if (request.isDisplayNamePresent()) {
      organization.setDisplayName(request.getDisplayName());
    }
    if (request.isLogoKeyPresent()) {
      organization.setLogoKey(request.getLogoKey());
    }
    if (request.isDescriptionPresent()) {
      organization.setDescription(request.getDescription());
    }
    if (request.isContactEmailPresent()) {
      organization.setContactEmail(request.getContactEmail());
    }
    if (request.isContactPhonePresent()) {
      organization.setContactPhone(request.getContactPhone());
    }
  }
}
