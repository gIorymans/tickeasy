package com.tickeasy.ticketing.model.dto;

import java.util.List;

public record AttendeePageResponse(
    List<AttendeeResponse> content,
    int page,
    int size,
    long totalElements,
    int totalPages,
    List<String> ticketClasses) {

  public static AttendeePageResponse of(
      List<AttendeeResponse> content,
      int page,
      int size,
      long totalElements,
      List<String> ticketClasses) {
    int totalPages = size < 1 ? 0 : (int) Math.ceil((double) totalElements / size);
    return new AttendeePageResponse(content, page, size, totalElements, totalPages, ticketClasses);
  }
}
