package com.tickeasy.catalog.model.dto.event;

public record AdminEventReviewCountsResponse(
    QueueCount eventSubmissions, QueueCount eventChangeRequests, int slaBusinessDays) {

  public record QueueCount(long pending, long unclaimed, long overdue) {}
}
