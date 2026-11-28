package com.tickeasy.catalog.model.dto.refund;

import com.tickeasy.catalog.model.entity.RefundRequest;
import com.tickeasy.common.dto.PageRequest;
import lombok.AllArgsConstructor;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;

/** Filters of the refund requests of one event, newest first. */
@Data
@NoArgsConstructor
@AllArgsConstructor
@EqualsAndHashCode(callSuper = true)
public class RefundRequestListQuery extends PageRequest {

  private RefundRequest.Status status;
}
