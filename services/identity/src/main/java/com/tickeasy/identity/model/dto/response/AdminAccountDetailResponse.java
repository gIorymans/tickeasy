package com.tickeasy.identity.model.dto.response;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.tickeasy.identity.model.enums.AccountSignInMethod;
import com.tickeasy.identity.model.enums.AccountStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Full account record for the admin detail page. */
public record AdminAccountDetailResponse(
    UUID id,
    String email,
    String displayName,
    String fullName,
    String phone,
    List<AccountSignInMethod> signInMethods,
    AdminAccountMembershipResponse membership,
    @JsonProperty("isPlatformAdmin") boolean platformAdmin,
    AccountStatus status,
    Instant createdAt,
    Instant termsAcceptedAt,
    /** Orders belong to Booking; null until Identity can read them over gRPC. */
    Long orderCount,
    /** Valid tickets belong to Ticketing; null until Identity can read them over gRPC. */
    Long validTicketCount,
    /** Locks and unlocks, newest first. */
    List<StatusChange> statusHistory) {

  /** One lock or unlock with its reason; {@code action} is LOCK or UNLOCK. */
  public record StatusChange(
      UUID id, String action, String reason, Instant occurredAt, Actor actor) {}

  /**
   * @param name display name, full name or email, whichever is set first
   */
  public record Actor(UUID accountId, String name) {}
}
