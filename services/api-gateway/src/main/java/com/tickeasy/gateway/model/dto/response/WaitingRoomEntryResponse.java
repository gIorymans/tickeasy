package com.tickeasy.gateway.model.dto.response;

import com.tickeasy.gateway.model.enums.WaitingRoomEntryStatus;
import java.time.Instant;
import lombok.Builder;
import lombok.Value;

/** API representation of a buyer's place in a session's waiting room. */
@Value
@Builder
public class WaitingRoomEntryResponse {

  /**
   * Entry id; {@code null} when the session sold out or was cancelled before an entry could be
   * created.
   */
  String entryId;

  String sessionId;
  WaitingRoomEntryStatus status;

  /** 1-based position while {@code WAITING}, otherwise {@code null}. */
  Long position;

  /** Estimated seconds until admission while {@code WAITING}, otherwise {@code null}. */
  Long estimatedWaitSeconds;

  /** Tickets left for the session; {@code null} until Booking publishes the inventory counter. */
  Long remainingTickets;

  /** Queue pass to send as {@code X-Queue-Pass} when reserving; set only while {@code ADMITTED}. */
  String passId;

  Instant passExpiresAt;

  /**
   * When the sale starts and the {@code PRE_QUEUE} order is drawn; {@code null} for sessions of
   * events without their own waiting room.
   */
  Instant saleStartAt;

  /** Whether the event's sales are paused; no one is admitted until they resume. */
  boolean salesPaused;
}
