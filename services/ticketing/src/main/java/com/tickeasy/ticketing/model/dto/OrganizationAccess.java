package com.tickeasy.ticketing.model.dto;

import com.tickeasy.common.enums.UserRole;
import java.util.Set;
import java.util.UUID;

public record OrganizationAccess(UserRole role, Set<UUID> assignedEventIds) {

  public boolean canViewAttendees(UUID eventId) {
    if (role == UserRole.ORG_MANAGER) {
      return true;
    }
    return (role == UserRole.EVENT_MANAGER || role == UserRole.CHECKIN_STAFF)
        && assignedEventIds != null
        && assignedEventIds.contains(eventId);
  }

  public boolean canExportAttendees(UUID eventId) {
    if (role == UserRole.ORG_MANAGER) {
      return true;
    }
    return role == UserRole.EVENT_MANAGER
        && assignedEventIds != null
        && assignedEventIds.contains(eventId);
  }
}
