package com.tickeasy.identity.model.mapper;

import com.tickeasy.identity.model.dto.GoogleOAuthProfile;
import com.tickeasy.identity.model.dto.PendingRegistration;
import com.tickeasy.identity.model.dto.request.UpdateAccountRequest;
import com.tickeasy.identity.model.dto.response.AccountMembershipResponse;
import com.tickeasy.identity.model.dto.response.AccountResponse;
import com.tickeasy.identity.model.dto.response.ProfileResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import java.time.Instant;
import java.util.List;
import org.mapstruct.Builder;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;
import org.mapstruct.MappingTarget;

@Mapper(componentModel = "spring", builder = @Builder(disableBuilder = true))
public interface AccountMapper {

  @Mapping(target = "id", ignore = true)
  @Mapping(target = "googleId", ignore = true)
  @Mapping(target = "phone", ignore = true)
  @Mapping(target = "avatarKey", ignore = true)
  @Mapping(target = "status", constant = "ACTIVE")
  @Mapping(target = "deletedAt", ignore = true)
  @Mapping(target = "createdAt", ignore = true)
  @Mapping(target = "updatedAt", ignore = true)
  @Mapping(target = "termsAcceptedAt", expression = "java(now())")
  Account toAccount(PendingRegistration pendingRegistration);

  @Mapping(target = "id", ignore = true)
  @Mapping(target = "passwordHash", ignore = true)
  @Mapping(target = "displayName", source = "profile.fullName")
  @Mapping(target = "phone", ignore = true)
  @Mapping(target = "avatarKey", ignore = true)
  @Mapping(target = "status", constant = "ACTIVE")
  @Mapping(target = "termsAcceptedAt", expression = "java(now())")
  @Mapping(target = "termsVersion", source = "termsVersion")
  @Mapping(target = "deletedAt", ignore = true)
  @Mapping(target = "createdAt", ignore = true)
  @Mapping(target = "updatedAt", ignore = true)
  Account toGoogleAccount(GoogleOAuthProfile profile, String termsVersion);

  @Mapping(target = "hasPassword", expression = "java(account.getPasswordHash() != null)")
  @Mapping(target = "googleLinked", expression = "java(account.getGoogleId() != null)")
  @Mapping(target = "roles", source = "roles")
  @Mapping(target = "membership", source = "membership")
  @Mapping(target = "avatarUrl", source = "avatarUrl")
  AccountResponse toAccountResponse(
      Account account, List<String> roles, AccountMembershipResponse membership, String avatarUrl);

  @Mapping(target = "accountId", source = "account.id")
  @Mapping(target = "avatarUrl", source = "avatarUrl")
  ProfileResponse toProfileResponse(Account account, String avatarUrl);

  @Mapping(target = "organizationId", source = "membership.orgId")
  @Mapping(target = "organizationName", source = "organization.displayName")
  @Mapping(target = "roleCode", source = "role.code")
  @Mapping(target = "representative", source = "membership.representative")
  AccountMembershipResponse toMembershipResponse(
      OrganizationMembership membership, Organization organization, Role role);

  /** Applies only fields explicitly present in the JSON merge-style patch request. */
  default void updateAccount(UpdateAccountRequest request, @MappingTarget Account account) {
    if (request.isDisplayNamePresent()) {
      account.setDisplayName(request.getDisplayName());
    }
    if (request.isFullNamePresent()) {
      account.setFullName(request.getFullName());
    }
    if (request.isPhonePresent()) {
      account.setPhone(request.getPhone());
    }
  }

  /** Returns the UTC acceptance timestamp used by generated mapping code. */
  default Instant now() {
    return Instant.now();
  }
}
