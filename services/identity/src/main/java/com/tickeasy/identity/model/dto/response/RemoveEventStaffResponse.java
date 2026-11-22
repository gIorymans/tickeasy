package com.tickeasy.identity.model.dto.response;

import java.util.UUID;

/** Result of removing a member from an event. */
public record RemoveEventStaffResponse(UUID membershipId, UUID eventId, boolean removed) {}
