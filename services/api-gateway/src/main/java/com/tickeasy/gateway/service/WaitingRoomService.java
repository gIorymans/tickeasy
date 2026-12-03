package com.tickeasy.gateway.service;

import com.tickeasy.gateway.model.dto.request.WaitingRoomAlertRequest;
import com.tickeasy.gateway.model.dto.response.WaitingRoomAlertResponse;
import com.tickeasy.gateway.model.dto.response.WaitingRoomEntryResponse;
import com.tickeasy.gateway.model.dto.response.WaitingRoomSessionResponse;
import com.tickeasy.gateway.model.enums.WaitingRoomMode;
import org.springframework.http.codec.ServerSentEvent;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/** Virtual waiting room that throttles buyers before they may reserve tickets. */
public interface WaitingRoomService {

  /**
   * Joins the waiting room of a session, or returns the buyer's live entry for it.
   *
   * <p>When the room is off the entry is admitted at once with a queue pass. When it is on the
   * buyer is queued, unless inventory is known to be zero, in which case the result is {@code
   * SOLD_OUT} without an entry.
   *
   * @param accountId buyer account id
   * @param sessionId event session id
   * @return the entry and whether it was created by this call
   * @throws com.tickeasy.common.exception.BusinessException {@code WAITING_ROOM_UNAVAILABLE} when
   *     Redis fails
   */
  Mono<EntryResult> createEntry(String accountId, String sessionId);

  /**
   * Reads an entry of the buyer.
   *
   * @param accountId buyer account id
   * @param entryId entry id
   * @return the entry
   * @throws com.tickeasy.common.exception.BusinessException {@code WAITING_ROOM_ENTRY_NOT_FOUND}
   *     when the entry does not exist, has expired or belongs to another account; {@code
   *     WAITING_ROOM_UNAVAILABLE} when Redis fails
   */
  Mono<WaitingRoomEntryResponse> getEntry(String accountId, String entryId);

  /**
   * Streams updates of an entry until it is admitted, sold out or expired. The current state is
   * sent first; the stream also ends after the configured timeout so clients reconnect.
   *
   * @param accountId buyer account id
   * @param entryId entry id
   * @return events named {@code POSITION_UPDATE}, {@code ADMITTED}, {@code SOLD_OUT} or {@code
   *     EXPIRED}
   * @throws com.tickeasy.common.exception.BusinessException as for {@link #getEntry}, before the
   *     first event only; later Redis failures skip an update instead of ending the stream
   */
  Flux<ServerSentEvent<WaitingRoomEntryResponse>> streamEntryEvents(
      String accountId, String entryId);

  /**
   * Sets the manual mode of a session's waiting room; it overrides SigNoz alerts until set back to
   * {@code AUTO}.
   *
   * @param accountId account making the change
   * @param sessionId event session id
   * @param mode new mode
   * @return state after the change
   * @throws com.tickeasy.common.exception.BusinessException {@code WAITING_ROOM_SESSION_ID_INVALID}
   *     for a malformed session id, {@code WAITING_ROOM_UNAVAILABLE} when Redis fails
   */
  Mono<WaitingRoomSessionResponse> updateMode(
      String accountId, String sessionId, WaitingRoomMode mode);

  /**
   * Reads the waiting room of a session: the mode last set by an admin ({@code AUTO} when none was
   * set), whether buyers are queued now, the queue length and alert counts. The mode is kept per
   * session, so it stays the same when the event's sale opens.
   *
   * @param sessionId event session id
   * @return current state
   * @throws com.tickeasy.common.exception.BusinessException {@code WAITING_ROOM_SESSION_ID_INVALID}
   *     for a malformed session id, {@code WAITING_ROOM_UNAVAILABLE} when Redis fails
   */
  Mono<WaitingRoomSessionResponse> getSessionState(String sessionId);

  /**
   * Records a SigNoz alert notification. Firing alerts switch on the rooms they apply to; resolved
   * alerts let them switch off after the recovery hold, once the queue is empty.
   *
   * @param authorization {@code Authorization} header of the webhook call
   * @param request alert notification
   * @return numbers of alerts recorded and skipped
   * @throws com.tickeasy.common.exception.BusinessException {@code
   *     WAITING_ROOM_WEBHOOK_NOT_CONFIGURED} when the gateway has no secret, {@code
   *     WAITING_ROOM_WEBHOOK_UNAUTHORIZED} when the secret is missing or wrong, {@code
   *     WAITING_ROOM_UNAVAILABLE} when Redis fails
   */
  Mono<WaitingRoomAlertResponse> handleAlert(String authorization, WaitingRoomAlertRequest request);

  /**
   * Tells whether a buyer may book a session: the room is off, or the buyer holds a valid pass.
   * Fails closed: Redis times out when the gateway is overloaded, exactly when the room matters
   * most, and Booking cannot hold tickets without Redis either.
   *
   * @param accountId buyer account id
   * @param sessionId event session id; a malformed id is left for the owning service to reject
   * @param passId queue pass sent by the buyer, or {@code null} when none
   * @return {@code true} when the buyer may book
   * @throws com.tickeasy.common.exception.BusinessException {@code WAITING_ROOM_UNAVAILABLE} when
   *     Redis fails
   */
  Mono<Boolean> hasAdmission(String accountId, String sessionId, String passId);

  /**
   * Ends a queue pass once it has been used for a hold, so the next hold needs a new turn while the
   * room is on. A pass of another account or session is left untouched. Never fails: the hold has
   * already succeeded and an unconsumed pass still expires with its TTL.
   *
   * @param accountId buyer account id
   * @param sessionId event session id the hold was made for
   * @param passId queue pass sent with the hold
   * @return completion signal
   */
  Mono<Void> consumePass(String accountId, String sessionId, String passId);

  /**
   * Result of {@link #createEntry}.
   *
   * @param entry the buyer's entry
   * @param created {@code true} when this call created the entry
   */
  record EntryResult(WaitingRoomEntryResponse entry, boolean created) {}
}
