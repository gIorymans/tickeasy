package com.tickeasy.identity.model.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.tickeasy.identity.model.enums.AccountSignInMethod;
import com.tickeasy.identity.model.enums.AccountStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** One row of the admin account list. */
public record AdminAccountSummaryResponse(
    UUID id,
    String email,
    String displayName,
    String fullName,
    List<AccountSignInMethod> signInMethods,
    /** Null when the account belongs to no organization. */
    AdminAccountMembershipResponse membership,
    @JsonProperty("isPlatformAdmin") boolean platformAdmin,
    AccountStatus status,
    Instant createdAt) {}
