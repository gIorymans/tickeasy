package com.tickeasy.identity.model.enums;

/**
 * Lifecycle of an organization staff invitation. A PENDING row past its expiry is reported as
 * EXPIRED and is persisted as EXPIRED only when another invitation needs the same email slot.
 */
public enum OrganizationInvitationStatus {
  PENDING,
  ACCEPTED,
  REJECTED,
  REVOKED,
  EXPIRED
}
