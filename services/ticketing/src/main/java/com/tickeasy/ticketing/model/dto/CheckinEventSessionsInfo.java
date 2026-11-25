package com.tickeasy.ticketing.model.dto;

import java.util.List;
import java.util.UUID;

/** Event ownership and ordered sessions returned by Catalog for check-in staff. */
public record CheckinEventSessionsInfo(
    UUID eventId, UUID organizationId, List<CheckinSessionInfo> sessions) {}
