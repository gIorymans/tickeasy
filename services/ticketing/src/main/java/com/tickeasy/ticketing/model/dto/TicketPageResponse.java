package com.tickeasy.ticketing.model.dto;

import java.time.Instant;
import java.util.List;

/** One page of "Vé của tôi" with the server clock so the client can correct its own. */
public record TicketPageResponse(
    List<TicketSummaryResponse> content,
    int page,
    int size,
    long totalElements,
    int totalPages,
    Instant serverTime) {

  public static TicketPageResponse of(
      List<TicketSummaryResponse> content,
      int page,
      int size,
      long totalElements,
      Instant serverTime) {
    int totalPages = size < 1 ? 0 : (int) Math.ceil((double) totalElements / size);
    return new TicketPageResponse(content, page, size, totalElements, totalPages, serverTime);
  }
}
