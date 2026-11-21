package com.tickeasy.catalog.event.payload;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record EventChangeApprovedPayload(
    UUID eventId,
    UUID orgId,
    String changeRequestId,
    UUID reviewedBy,
    Instant approvedAt,
    List<String> changedFields,
    Instant saleStartAt,
    Instant saleEndAt,
    List<SessionChangeInfo> sessions) {

  public record SessionChangeInfo(
      String sessionId,
      Integer sessionNo,
      Instant startsAt,
      Instant endsAt,
      Instant checkinOpensAt,
      Instant checkinClosesAt) {}
}
