package com.tickeasy.catalog.model.dto.seatmap;

import java.time.Instant;
import java.util.List;
import lombok.Builder;
import lombok.Value;

/** API representation of a seat-map and its numbered seats. */
@Value
@Builder
public class SeatMapResponse {
  String id;
  String eventId;
  String name;
  List<ZoneResponse> zones;
  boolean locked;
  long usedByEventCount;
  Instant createdAt;
  List<SeatResponse> seats;

  /** API representation of one zone. */
  @Value
  @Builder
  public static class ZoneResponse {
    String id;
    String name;
    String color;
    String type;
    Integer capacity;
  }

  /** API representation of one numbered seat. */
  @Value
  @Builder
  public static class SeatResponse {
    String id;
    String zoneId;
    String row;
    Integer col;
    String label;
    Integer x;
    Integer y;
  }
}
