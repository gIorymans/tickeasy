package com.tickeasy.identity.model.enums;

/**
 * Catalog of reasons an organizer application can be rejected. Only defects that cannot be fixed by
 * a supplement are listed (account-authorization-business.md 3.4).
 */
public enum OrganizerApplicationRejectionReason {
  /** Tax code does not exist or is no longer active. */
  TAX_CODE_INVALID,
  /** Documents show signs of forgery. */
  FORGED_DOCUMENT,
  /** Linked to an organization locked for fraud or unrecovered debt. */
  RISK_CRITERIA,
  /** Signs of impersonation. */
  IMPERSONATION,
  /** Another unfixable defect, explained in the note. */
  OTHER
}
