package com.tickeasy.identity.model.mapper;

import com.tickeasy.identity.model.dto.PendingRegistration;
import com.tickeasy.identity.model.entity.Account;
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
  @Mapping(target = "termsAcceptedAt", expression = "java(java.time.Instant.now())")
  Account toAccount(PendingRegistration pendingRegistration);
}
