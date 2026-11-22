package com.tickeasy.identity.model.enums;

/**
 * What a legal change request touches, derived from the fields that differ from the organization's
 * current data. Shown in the admin queue so reviewers know which criteria of
 * account-authorization-business.md 3.2 apply.
 */
public enum OrganizationChangeType {
  /** Legal name, address, city or business license. */
  LEGAL_INFO,
  /** Settlement bank account; every organization manager is told once it is approved. */
  PAYOUT_ACCOUNT,
  /** Legal representative name, ID card number or ID card images. */
  REPRESENTATIVE,
  /** More than one of the groups above. */
  COMBINED,
  /** Nothing differs from the current data, for example only supporting documents were sent. */
  NONE
}
