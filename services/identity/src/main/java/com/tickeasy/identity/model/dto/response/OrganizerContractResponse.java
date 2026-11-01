package com.tickeasy.identity.model.dto.response;

import java.time.Instant;
import java.util.List;

/** The organizer service contract currently available for electronic acceptance. */
public record OrganizerContractResponse(
    String version,
    String title,
    Instant effectiveDate,
    List<String> termsSummary,
    String contentMarkdown) {}
