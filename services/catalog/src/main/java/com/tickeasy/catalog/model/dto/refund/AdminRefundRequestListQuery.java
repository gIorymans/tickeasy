package com.tickeasy.catalog.model.dto.refund;

import com.tickeasy.catalog.model.entity.RefundRequest;
import com.tickeasy.common.dto.PageRequest;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

/**
 * Admin queue filters. Without a status the queue shows PENDING_APPROVAL requests; the queue is
 * sorted oldest first so the longest waiting request is reviewed first.
 */
@Data
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
public class AdminRefundRequestListQuery extends PageRequest {

  private RefundRequest.Status status;
  private UUID eventId;
  private UUID orgId;
}
