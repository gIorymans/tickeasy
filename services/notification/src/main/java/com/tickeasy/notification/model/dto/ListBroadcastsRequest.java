package com.tickeasy.notification.model.dto;

import com.tickeasy.common.dto.PageRequest;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Pagination of the broadcast history of an event, newest first. */
@Data
@EqualsAndHashCode(callSuper = true)
public class ListBroadcastsRequest extends PageRequest {}
