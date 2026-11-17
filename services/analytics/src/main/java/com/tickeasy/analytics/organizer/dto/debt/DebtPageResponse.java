package com.tickeasy.analytics.organizer.dto.debt;

import com.tickeasy.common.dto.PageResponse;
import lombok.EqualsAndHashCode;
import lombok.Getter;

/** One page of debts plus the organization's unpaid total across every page. */
@Getter
@EqualsAndHashCode(callSuper = true)
public class DebtPageResponse extends PageResponse<DebtSummaryResponse> {
  /** Sum of the amounts of every UNPAID debt of the organization, ignoring filters. */
  private final long unpaidTotalAmount;

  public DebtPageResponse(PageResponse<DebtSummaryResponse> page, long unpaidTotalAmount) {
    super(
        page.getContent(),
        page.getPage(),
        page.getSize(),
        page.getTotalElements(),
        page.getTotalPages());
    this.unpaidTotalAmount = unpaidTotalAmount;
  }
}
