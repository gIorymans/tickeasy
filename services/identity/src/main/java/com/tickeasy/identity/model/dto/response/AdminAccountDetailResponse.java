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
    /** Paid orders, from Booking; null when Booking could not answer. */
    Long orderCount,
    /** Valid tickets, from Ticketing; null when they could not be counted. */
    Long validTicketCount,
    /** Locks and unlocks, newest first. */
    List<StatusChange> statusHistory) {

  public AdminAccountDetailResponse withPurchases(Long orders, Long validTickets) {
    return new AdminAccountDetailResponse(
        id,
        email,
        displayName,
        fullName,
        phone,
        signInMethods,
        membership,
        platformAdmin,
        status,
        createdAt,
        termsAcceptedAt,
        orders,
        validTickets,
        statusHistory);
  }

  /** One lock or unlock with its reason; {@code action} is LOCK or UNLOCK. */
  public record StatusChange(
      UUID id, String action, String reason, Instant occurredAt, Actor actor) {}

  /**
   * @param name display name, full name or email, whichever is set first
   */
  public record Actor(UUID accountId, String name) {}
}
