package com.tickeasy.analytics.model.dto.settlement;

import java.util.UUID;

public record SettlementExportFilters(String status, UUID orgId, UUID eventId, String keyword) {}
