package com.tickeasy.identity.model.enums;

/** Platform staff actions recorded in {@code admin_audit_logs}. */
public enum AdminAuditAction {
  /** Short-lived URLs to identity or legal documents were issued to a staff member. */
  DOCUMENT_VIEWED,
  /** A staff member took a record from the queue to review it. */
  CLAIMED,
  /** The system handed a resubmitted record back to the staff member who reviewed it before. */
  ASSIGNED,
  /** The reviewing staff member returned the record to the queue. */
  RELEASED,
  APPROVED,
  /** The submitter was asked to fix the listed fields before a deadline. */
  SUPPLEMENT_REQUESTED,
  REJECTED,
  /** The system closed a record whose supplement deadline passed without a resubmission. */
  EXPIRED
}
