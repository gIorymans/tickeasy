package com.tickeasy.identity.service;

import java.time.Instant;

/**
 * Enforces the supplement deadline of NEED_INFO applications (account-authorization-business.md
 * 3.4): one reminder before the deadline, then EXPIRED once it passes.
 */
public interface OrganizerApplicationSupplementDeadlineService {

  /**
   * Writes one reminder event per application whose deadline falls within the reminder window.
   *
   * @return number of applications reminded
   */
  int sendReminders(Instant now);

  /**
   * Moves applications past their deadline to EXPIRED, which frees the applicant and the tax code
   * for a new application.
   *
   * @return number of applications expired
   */
  int expireOverdue(Instant now);
}
