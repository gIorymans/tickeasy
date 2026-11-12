package com.tickeasy.identity.model.dto.response;

/** Open items of the review queues owned by Identity, for the admin sidebar. */
public record AdminQueueCountsResponse(
    QueueCount organizerApplications,
    QueueCount organizationChangeRequests,
    /** Business days an item may wait before it is overdue (system parameter). */
    int slaBusinessDays) {

  /**
   * @param pending items awaiting a decision, whether or not someone has claimed them
   * @param unclaimed pending items no staff member has claimed yet
   * @param overdue pending items past the review SLA
   */
  public record QueueCount(long pending, long unclaimed, long overdue) {}
}
