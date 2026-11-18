package com.tickeasy.ticketing.model.dto;

import com.tickeasy.common.dto.PageRequest;
import com.tickeasy.common.validation.ValidEnum;
import lombok.Data;
import lombok.EqualsAndHashCode;

/** Query of "Vé của tôi": pagination plus the tab; the tab defaults to {@code UPCOMING}. */
@Data
@EqualsAndHashCode(callSuper = true)
public class ListMyTicketsRequest extends PageRequest {
  @ValidEnum(enumClass = TicketTimeframe.class, message = "TICKET_TIMEFRAME_INVALID")
  private String timeframe;

  public TicketTimeframe resolvedTimeframe() {
    if (timeframe == null) {
      return TicketTimeframe.UPCOMING;
    }
    return TicketTimeframe.valueOf(timeframe);
  }
}
