package com.tickeasy.booking.model.value;

import com.tickeasy.common.enums.EventSessionStatus;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.SeatType;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * What booking step 1 needs of a session, read from the Catalog read model and cached in Redis.
 * Lists must be {@code ArrayList}s: the Redis serializer records their concrete type.
 */
public record SessionBookingSnapshot(
    UUID eventId,
    String slug,
    String nameVi,
    String nameEn,
    EventStatus eventStatus,
    Instant saleStartAt,
    Instant saleEndAt,
    boolean salesPaused,
    String currency,
    Integer maxTicketsPerAccount,
    boolean waitingRoomEnabled,
    boolean recipientIdentityRequired,
    String sessionId,
    int sessionNo,
    Instant startsAt,
    Instant endsAt,
    EventSessionStatus sessionStatus,
    String seatMapId,
    List<TicketType> ticketTypes,
    String venueNameVi,
    String venueNameEn,
    List<ZoneSnapshot> zones) {

  /** Snapshot without venue and zones, for callers that do not need them. */
  public SessionBookingSnapshot(
      UUID eventId,
      String slug,
      String nameVi,
      String nameEn,
      EventStatus eventStatus,
      Instant saleStartAt,
      Instant saleEndAt,
      boolean salesPaused,
      String currency,
      Integer maxTicketsPerAccount,
      boolean waitingRoomEnabled,
      boolean recipientIdentityRequired,
      String sessionId,
      int sessionNo,
      Instant startsAt,
      Instant endsAt,
      EventSessionStatus sessionStatus,
      String seatMapId,
      List<TicketType> ticketTypes) {
    this(
        eventId,
        slug,
        nameVi,
        nameEn,
        eventStatus,
        saleStartAt,
        saleEndAt,
        salesPaused,
        currency,
        maxTicketsPerAccount,
        waitingRoomEnabled,
        recipientIdentityRequired,
        sessionId,
        sessionNo,
        startsAt,
        endsAt,
        sessionStatus,
        seatMapId,
        ticketTypes,
        null,
        null,
        new ArrayList<>());
  }

  public record TicketType(
      String id,
      String nameVi,
      String nameEn,
      SeatType seatType,
      long price,
      int maxPerOrder,
      Instant saleStartAt,
      Instant saleEndAt,
      List<String> zoneIds,
      List<PriceTierSnapshot> priceTiers,
      List<GroupDiscountSnapshot> groupDiscounts) {}
}
