package com.tickeasy.identity.model.enums;

/** Kind of record an audit entry or a document view refers to. */
public enum AdminAuditTargetType {
  /** An organizations row from its first submission on; the id is the organization id. */
  ORGANIZER_APPLICATION,
  ORGANIZATION_CHANGE_REQUEST
}
