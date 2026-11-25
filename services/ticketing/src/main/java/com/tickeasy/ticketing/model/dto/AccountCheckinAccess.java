package com.tickeasy.ticketing.model.dto;

import java.util.List;
import java.util.UUID;

/** Check-in scope of an active organization membership returned by Identity. */
public record AccountCheckinAccess(
    UUID organizationId, String role, boolean orgWide, List<UUID> assignedEventIds) {}
