package com.tickeasy.identity.model.enums;

/** Review state of an organizer application, from first draft to final decision. */
public enum VerificationStatus {
  DRAFT,
  PENDING,
  REVIEWING,
  NEED_INFO,
  APPROVED,
  REJECTED,
  EXPIRED
}
