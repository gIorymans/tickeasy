package com.tickeasy.identity.model.mapper;

import com.tickeasy.identity.model.dto.GoogleOAuthProfile;
import com.tickeasy.identity.model.dto.PendingRegistration;
import com.tickeasy.identity.model.entity.Account;
import java.time.Instant;
import org.mapstruct.Builder;
import org.mapstruct.Mapper;
import org.mapstruct.Mapping;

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
  @Mapping(target = "displayName", source = "fullName")
  @Mapping(target = "phone", ignore = true)
  @Mapping(target = "avatarKey", ignore = true)
  @Mapping(target = "status", constant = "ACTIVE")
  @Mapping(target = "termsAcceptedAt", expression = "java(now())")
  @Mapping(target = "termsVersion", ignore = true)
  @Mapping(target = "deletedAt", ignore = true)
  @Mapping(target = "createdAt", ignore = true)
  @Mapping(target = "updatedAt", ignore = true)
  Account toGoogleAccount(GoogleOAuthProfile profile);

  /** Returns the UTC acceptance timestamp used by generated mapping code. */
  default Instant now() {
    return Instant.now();
  }
}
