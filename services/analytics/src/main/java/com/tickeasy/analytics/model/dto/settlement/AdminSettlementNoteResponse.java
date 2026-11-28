package com.tickeasy.analytics.model.dto.settlement;

import java.time.Instant;
import java.util.UUID;

public record AdminSettlementNoteResponse(
    UUID id, UUID settlementId, UUID authorId, String content, Instant createdAt) {}
