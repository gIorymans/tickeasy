package com.tickeasy.identity.model.enums;

/** Narrows an admin review queue by who is reviewing each record. */
public enum ReviewAssigneeFilter {
  ALL,
  /** Claimed by the calling staff member. */
  MINE,
  /** Claimed by another staff member. */
  OTHERS,
  /** Not claimed by anyone. */
  UNASSIGNED
}
