package com.tickeasy.booking.repository;

import com.tickeasy.common.enums.ReservationStatus;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.redis.core.HashOperations;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Repository;

/**
 * Reservations (phase 1 holds) in Redis, never in PostgreSQL (ticket-reservation-flow.md 1.2).
 *
 * <p>Keys: {@code reservation:{reservationId}} (hash: status, owner, items, expiry and the JSON
 * snapshot shown to the buyer), {@code reservation_active:{eventId}:{accountId}} (the one hold an
 * account may have per event, expiring with it) and {@code reservation_expiry} (sorted set of held
 * reservations by expiry time, for the expiry worker). At checkout the hash also keeps the
 * recipient and the applied voucher, whose use is held in {@code voucher_holds:{voucherId}} and
 * {@code voucher_account_holds:{voucherId}:{accountId}} (sorted sets of reservation ids scored by
 * their expiry) until the reservation ends. Holding and releasing also change the seat locks and
 * stock counters of {@link SessionInventoryRedisRepository}; both run as one Lua script so
 * concurrent buyers can never take the same seat or the last GA ticket twice.
 */
@Repository
public class ReservationRedisRepository {

  public static final String EXPIRY_INDEX_KEY = "reservation_expiry";

  private static final String ORDER_EXPIRY_CLAIM_PREFIX = "order_expiry_claim:";

  // KEYS: 1 expiry index. ARGV: 1 now ms, 2 limit, 3 lease end ms.
  // Read and re-score in one script, so two instances never claim the same member.
  private static final RedisScript<List> CLAIM_EXPIRED_SCRIPT =
      new DefaultRedisScript<>(
          """
          local ids = redis.call('ZRANGEBYSCORE', KEYS[1], '-inf', ARGV[1], 'LIMIT', 0,
            tonumber(ARGV[2]))
          for i = 1, #ids do
            redis.call('ZADD', KEYS[1], 'XX', ARGV[3], ids[i])
          end
          return ids
          """,
          List.class);

  /** Result of a hold attempt; {@code itemIndex} is 0-based in the seat or GA list sent. */
  public record HoldResult(HoldOutcome outcome, int itemIndex, long remaining, String activeId) {}

  public enum HoldOutcome {
    HELD,
    ACTIVE_RESERVATION,
    SEAT_UNAVAILABLE,
    SOLD_OUT,
    INVENTORY_MISSING
  }

  /** A GA line of a hold. */
  public record GaQuantity(String ticketTypeId, int quantity) {}

  /**
   * Fields of a stored reservation.
   *
   * @param voucherId voucher whose use the reservation holds, null without one
   * @param recipient JSON of the ticket recipient entered at checkout, null until then
   */
  public record StoredReservation(
      UUID id,
      ReservationStatus status,
      UUID accountId,
      UUID eventId,
      String sessionId,
      int quantity,
      Instant expiresAt,
      String snapshot,
      UUID voucherId,
      String voucherCode,
      String recipient) {}

  /** Result of a checkout change (recipient or voucher) on a reservation. */
  public enum CheckoutWrite {
    UPDATED,
    UNCHANGED,
    NOT_FOUND,
    RELEASED,
    EXPIRED,
    VOUCHER_EXHAUSTED,
    VOUCHER_ACCOUNT_LIMIT
  }

  // KEYS: 1 reservation, 2 active marker, 3 seat state, 4 session total, 5 expiry index,
  // then one seat lock per seat and one GA counter per GA line.
  // ARGV: 1 reservationId, 2 hold seconds, 3 reservation seconds, 4 expiresAt ms, 5 seat count,
  // 6 accountId, 7 eventId, 8 sessionId, 9 seat ids csv, 10 GA lines csv (typeId:qty),
  // 11 snapshot JSON, 12 createdAt ms, then the seat ids and the GA quantities.
  // Every check runs before the first write, so a refusal leaves Redis untouched.
  private static final RedisScript<List> HOLD_SCRIPT =
      new DefaultRedisScript<>(
          """
          local seat_count = tonumber(ARGV[5])
          local ga_count = #KEYS - 5 - seat_count
          local active = redis.call('GET', KEYS[2])
          if active then
            return {'ACTIVE_RESERVATION', '0', '0', active}
          end
          for i = 1, seat_count do
            local state = redis.call('HGET', KEYS[3], ARGV[12 + i])
            if not state then
              return {'INVENTORY_MISSING', tostring(i - 1), '0', ''}
            end
            if state ~= 'AVAILABLE' or redis.call('EXISTS', KEYS[5 + i]) == 1 then
              return {'SEAT_UNAVAILABLE', tostring(i - 1), '0', ''}
            end
          end
          local total = seat_count
          for j = 1, ga_count do
            local quantity = tonumber(ARGV[12 + seat_count + j])
            local left = redis.call('GET', KEYS[5 + seat_count + j])
            if not left then
              return {'INVENTORY_MISSING', tostring(j - 1), '0', ''}
            end
            if tonumber(left) < quantity then
              return {'SOLD_OUT', tostring(j - 1), left, ''}
            end
            total = total + quantity
          end
          for i = 1, seat_count do
            redis.call('SET', KEYS[5 + i], ARGV[1], 'EX', ARGV[2])
          end
          for j = 1, ga_count do
            redis.call('DECRBY', KEYS[5 + seat_count + j], ARGV[12 + seat_count + j])
          end
          if redis.call('EXISTS', KEYS[4]) == 1 then
            redis.call('DECRBY', KEYS[4], total)
          end
          redis.call('HSET', KEYS[1], 'status', 'HELD', 'accountId', ARGV[6], 'eventId', ARGV[7],
            'sessionId', ARGV[8], 'seatIds', ARGV[9], 'gaItems', ARGV[10], 'snapshot', ARGV[11],
            'expiresAt', ARGV[4], 'createdAt', ARGV[12], 'quantity', tostring(total))
          redis.call('EXPIRE', KEYS[1], ARGV[3])
          redis.call('SET', KEYS[2], ARGV[1], 'EX', ARGV[2])
          redis.call('ZADD', KEYS[5], ARGV[4], ARGV[1])
          return {'HELD', '0', '0', ''}
          """,
          List.class);

  // KEYS: 1 reservation, 2 expiry index. ARGV: 1 reservationId, 2 accountId, 3 now ms,
  // 4 retention seconds. Returns the final status, or NOT_FOUND for a missing or foreign hold.
  // Only a HELD reservation gives stock back, so repeating a release changes nothing. A seat lock
  // is deleted only while it still holds this reservation: after expiry another buyer may own it.
  private static final RedisScript<String> RELEASE_SCRIPT =
      new DefaultRedisScript<>(
          """
          local r = redis.call('HMGET', KEYS[1], 'status', 'accountId', 'eventId', 'sessionId',
            'seatIds', 'gaItems', 'expiresAt')
          if not r[1] or r[2] ~= ARGV[2] then
            return 'NOT_FOUND'
          end
          if r[1] ~= 'HELD' then
            return r[1]
          end
          local voucher = redis.call('HGET', KEYS[1], 'voucherId')
          if voucher then
            redis.call('ZREM', 'voucher_holds:' .. voucher, ARGV[1])
            redis.call('ZREM', 'voucher_account_holds:' .. voucher .. ':' .. r[2], ARGV[1])
          end
          local session = r[4]
          local released = 0
          for seat in string.gmatch(r[5], '[^,]+') do
            local lock = 'seat_lock:' .. session .. ':' .. seat
            if redis.call('GET', lock) == ARGV[1] then
              redis.call('DEL', lock)
            end
            released = released + 1
          end
          for type_id, quantity in string.gmatch(r[6], '([^,:]+):(%d+)') do
            local counter = 'inventory_ga:' .. session .. ':' .. type_id
            if redis.call('EXISTS', counter) == 1 then
              redis.call('INCRBY', counter, quantity)
            end
            released = released + tonumber(quantity)
          end
          local total = 'inventory_total:' .. session
          if redis.call('EXISTS', total) == 1 then
            redis.call('INCRBY', total, released)
          end
          local active = 'reservation_active:' .. r[3] .. ':' .. r[2]
          if redis.call('GET', active) == ARGV[1] then
            redis.call('DEL', active)
          end
          redis.call('ZREM', KEYS[2], ARGV[1])
          local final = 'RELEASED'
          if tonumber(r[7]) <= tonumber(ARGV[3]) then
            final = 'EXPIRED'
          end
          redis.call('HSET', KEYS[1], 'status', final, 'releasedAt', ARGV[3])
          redis.call('EXPIRE', KEYS[1], ARGV[4])
          return final
          """,
          String.class);

  // KEYS: 1 reservation, 2 voucher holds, 3 voucher holds of the account.
  // ARGV: 1 reservationId, 2 accountId, 3 now ms, 4 voucherId, 5 voucher code,
  // 6 max usage (-1 for unlimited), 7 uses counted in PostgreSQL, 8 per account limit,
  // 9 uses of the account counted in PostgreSQL.
  // A hold is a member of both sorted sets scored by the expiry of the reservation, so a hold that
  // ran out stops counting without a worker. Checks and writes run in one script, so concurrent
  // buyers can never hold more uses than are left. Swapping vouchers frees the previous hold only
  // once the new one is taken.
  private static final RedisScript<String> APPLY_VOUCHER_SCRIPT =
      new DefaultRedisScript<>(
          """
          local r = redis.call('HMGET', KEYS[1], 'status', 'accountId', 'expiresAt', 'voucherId')
          if not r[1] or r[2] ~= ARGV[2] then
            return 'NOT_FOUND'
          end
          if r[1] == 'RELEASED' then
            return 'RELEASED'
          end
          local now = tonumber(ARGV[3])
          local expires = tonumber(r[3])
          if r[1] ~= 'HELD' or expires <= now then
            return 'EXPIRED'
          end
          redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', now)
          redis.call('ZREMRANGEBYSCORE', KEYS[3], '-inf', now)
          if r[4] == ARGV[4] then
            return 'UNCHANGED'
          end
          local max_usage = tonumber(ARGV[6])
          local held = redis.call('ZCARD', KEYS[2])
          if max_usage >= 0 and tonumber(ARGV[7]) + held >= max_usage then
            return 'VOUCHER_EXHAUSTED'
          end
          local account_held = redis.call('ZCARD', KEYS[3])
          if tonumber(ARGV[9]) + account_held >= tonumber(ARGV[8]) then
            return 'VOUCHER_ACCOUNT_LIMIT'
          end
          if r[4] then
            redis.call('ZREM', 'voucher_holds:' .. r[4], ARGV[1])
            redis.call('ZREM', 'voucher_account_holds:' .. r[4] .. ':' .. ARGV[2], ARGV[1])
          end
          local ttl = expires - now
          for i = 2, 3 do
            redis.call('ZADD', KEYS[i], expires, ARGV[1])
            if redis.call('PTTL', KEYS[i]) < ttl then
              redis.call('PEXPIRE', KEYS[i], ttl)
            end
          end
          redis.call('HSET', KEYS[1], 'voucherId', ARGV[4], 'voucherCode', ARGV[5])
          return 'UPDATED'
          """,
          String.class);

  // KEYS: 1 reservation. ARGV: 1 reservationId, 2 accountId, 3 now ms.
  // Gives back the voucher use held by the reservation; repeating it changes nothing.
  private static final RedisScript<String> REMOVE_VOUCHER_SCRIPT =
      new DefaultRedisScript<>(
          """
          local r = redis.call('HMGET', KEYS[1], 'status', 'accountId', 'expiresAt', 'voucherId')
          if not r[1] or r[2] ~= ARGV[2] then
            return 'NOT_FOUND'
          end
          if r[1] == 'RELEASED' then
            return 'RELEASED'
          end
          if r[1] ~= 'HELD' or tonumber(r[3]) <= tonumber(ARGV[3]) then
            return 'EXPIRED'
          end
          if not r[4] then
            return 'UNCHANGED'
          end
          redis.call('ZREM', 'voucher_holds:' .. r[4], ARGV[1])
          redis.call('ZREM', 'voucher_account_holds:' .. r[4] .. ':' .. ARGV[2], ARGV[1])
          redis.call('HDEL', KEYS[1], 'voucherId', 'voucherCode')
          return 'UPDATED'
          """,
          String.class);

  // KEYS: 1 reservation. ARGV: 1 accountId, 2 now ms, 3 recipient JSON.
  // Checked in the script so a hold that ends meanwhile is never written to.
  private static final RedisScript<String> SAVE_RECIPIENT_SCRIPT =
      new DefaultRedisScript<>(
          """
          local r = redis.call('HMGET', KEYS[1], 'status', 'accountId', 'expiresAt')
          if not r[1] or r[2] ~= ARGV[1] then
            return 'NOT_FOUND'
          end
          if r[1] == 'RELEASED' then
            return 'RELEASED'
          end
          if r[1] ~= 'HELD' or tonumber(r[3]) <= tonumber(ARGV[2]) then
            return 'EXPIRED'
          end
          redis.call('HSET', KEYS[1], 'recipient', ARGV[3])
          return 'UPDATED'
          """,
          String.class);

  /** Result of turning a held reservation into the hold of an order. */
  public enum OrderHoldWrite {
    ORDERED,
    NOT_FOUND,
    RELEASED,
    EXPIRED,
    ALREADY_ORDERED
  }

  /** Result of restoring the stock of an order paid after its hold was given up. */
  public enum RestoreOutcome {
    RESTORED,
    UNAVAILABLE
  }

  // KEYS: 1 reservation, 2 expiry index. ARGV: 1 reservationId, 2 accountId, 3 now ms,
  // 4 hold deadline ms, 5 orderId, 6 retention ms.
  // Keeps the seat locks and the voucher use of the hold until the payment time and its grace
  // have ended (ticket-reservation-flow.md 2.5). A seat lock that no longer holds this reservation
  // means the hold ran out meanwhile, so the order is refused. The reservation stays in the expiry
  // index with the new deadline so a hold whose order was never committed is still released.
  private static final RedisScript<String> ORDER_SCRIPT =
      new DefaultRedisScript<>(
          """
          local r = redis.call('HMGET', KEYS[1], 'status', 'accountId', 'eventId', 'sessionId',
            'seatIds', 'expiresAt', 'voucherId')
          if not r[1] or r[2] ~= ARGV[2] then
            return 'NOT_FOUND'
          end
          if r[1] == 'RELEASED' then
            return 'RELEASED'
          end
          if r[1] == 'ORDERED' or r[1] == 'COMPLETED' then
            return 'ALREADY_ORDERED'
          end
          local now = tonumber(ARGV[3])
          if r[1] ~= 'HELD' or tonumber(r[6]) <= now then
            return 'EXPIRED'
          end
          local session = r[4]
          for seat in string.gmatch(r[5], '[^,]+') do
            if redis.call('GET', 'seat_lock:' .. session .. ':' .. seat) ~= ARGV[1] then
              return 'EXPIRED'
            end
          end
          local deadline = tonumber(ARGV[4])
          for seat in string.gmatch(r[5], '[^,]+') do
            redis.call('PEXPIREAT', 'seat_lock:' .. session .. ':' .. seat, deadline)
          end
          if r[7] then
            local holds = {'voucher_holds:' .. r[7], 'voucher_account_holds:' .. r[7] .. ':' .. r[2]}
            for i = 1, 2 do
              redis.call('ZADD', holds[i], deadline, ARGV[1])
              if redis.call('PTTL', holds[i]) < deadline - now then
                redis.call('PEXPIREAT', holds[i], deadline)
              end
            end
          end
          local active = 'reservation_active:' .. r[3] .. ':' .. r[2]
          if redis.call('GET', active) == ARGV[1] then
            redis.call('DEL', active)
          end
          redis.call('ZADD', KEYS[2], deadline, ARGV[1])
          redis.call('HSET', KEYS[1], 'status', 'ORDERED', 'orderId', ARGV[5],
            'holdUntil', ARGV[4])
          redis.call('PEXPIREAT', KEYS[1], deadline + tonumber(ARGV[6]))
          return 'ORDERED'
          """,
          String.class);

  // KEYS: 1 reservation, 2 expiry index. ARGV: 1 reservationId, 2 new deadline ms, 3 now ms,
  // 4 retention ms. Pushes back the hold of an ordered reservation while Payment still waits for
  // a provider result. Returns 1 when extended, 0 when the reservation is no longer ordered.
  private static final RedisScript<Long> EXTEND_ORDER_SCRIPT =
      new DefaultRedisScript<>(
          """
          local r = redis.call('HMGET', KEYS[1], 'status', 'accountId', 'sessionId', 'seatIds',
            'voucherId')
          if r[1] ~= 'ORDERED' then
            return 0
          end
          local deadline = tonumber(ARGV[2])
          local now = tonumber(ARGV[3])
          for seat in string.gmatch(r[4], '[^,]+') do
            local lock = 'seat_lock:' .. r[3] .. ':' .. seat
            if redis.call('GET', lock) == ARGV[1] then
              redis.call('PEXPIREAT', lock, deadline)
            end
          end
          if r[5] then
            local holds = {'voucher_holds:' .. r[5], 'voucher_account_holds:' .. r[5] .. ':' .. r[2]}
            for i = 1, 2 do
              redis.call('ZADD', holds[i], deadline, ARGV[1])
              if redis.call('PTTL', holds[i]) < deadline - now then
                redis.call('PEXPIREAT', holds[i], deadline)
              end
            end
          end
          redis.call('ZADD', KEYS[2], deadline, ARGV[1])
          redis.call('HSET', KEYS[1], 'holdUntil', ARGV[2])
          redis.call('PEXPIREAT', KEYS[1], deadline + tonumber(ARGV[4]))
          return 1
          """,
          Long.class);

  // KEYS: 1 reservation, 2 expiry index. ARGV: 1 reservationId, 2 now ms, 3 retention seconds.
  // Marks the seats of a paid order SOLD, drops their locks and the voucher hold (the use is now
  // counted in PostgreSQL). GA stock was deducted when held, so it does not change. Returns the
  // status found when the reservation is not ORDERED, so a repeated call changes nothing.
  private static final RedisScript<String> COMPLETE_ORDER_SCRIPT =
      new DefaultRedisScript<>(
          """
          local r = redis.call('HMGET', KEYS[1], 'status', 'accountId', 'sessionId', 'seatIds',
            'voucherId')
          if not r[1] then
            return 'NOT_FOUND'
          end
          if r[1] ~= 'ORDERED' then
            return r[1]
          end
          local state = 'seat_state:' .. r[3]
          for seat in string.gmatch(r[4], '[^,]+') do
            redis.call('HSET', state, seat, 'SOLD')
            local lock = 'seat_lock:' .. r[3] .. ':' .. seat
            if redis.call('GET', lock) == ARGV[1] then
              redis.call('DEL', lock)
            end
          end
          if r[5] then
            redis.call('ZREM', 'voucher_holds:' .. r[5], ARGV[1])
            redis.call('ZREM', 'voucher_account_holds:' .. r[5] .. ':' .. r[2], ARGV[1])
          end
          redis.call('ZREM', KEYS[2], ARGV[1])
          redis.call('HSET', KEYS[1], 'status', 'COMPLETED', 'completedAt', ARGV[2])
          redis.call('EXPIRE', KEYS[1], ARGV[3])
          return 'COMPLETED'
          """,
          String.class);

  // KEYS: 1 reservation, 2 expiry index. ARGV: 1 reservationId, 2 now ms, 3 retention seconds,
  // 4 final status. Gives back the seats, GA stock and voucher use of an ordered reservation whose
  // order is cancelled unpaid, or of an ordered reservation left without an order. Same steps as
  // the release of a hold; only an ORDERED reservation changes stock, so repeating it is harmless.
  private static final RedisScript<String> RELEASE_ORDER_SCRIPT =
      new DefaultRedisScript<>(
          """
          local r = redis.call('HMGET', KEYS[1], 'status', 'accountId', 'eventId', 'sessionId',
            'seatIds', 'gaItems', 'voucherId')
          if not r[1] then
            return 'NOT_FOUND'
          end
          if r[1] ~= 'ORDERED' then
            return r[1]
          end
          if r[7] then
            redis.call('ZREM', 'voucher_holds:' .. r[7], ARGV[1])
            redis.call('ZREM', 'voucher_account_holds:' .. r[7] .. ':' .. r[2], ARGV[1])
          end
          local session = r[4]
          local released = 0
          for seat in string.gmatch(r[5], '[^,]+') do
            local lock = 'seat_lock:' .. session .. ':' .. seat
            if redis.call('GET', lock) == ARGV[1] then
              redis.call('DEL', lock)
            end
            released = released + 1
          end
          for type_id, quantity in string.gmatch(r[6], '([^,:]+):(%d+)') do
            local counter = 'inventory_ga:' .. session .. ':' .. type_id
            if redis.call('EXISTS', counter) == 1 then
              redis.call('INCRBY', counter, quantity)
            end
            released = released + tonumber(quantity)
          end
          local total = 'inventory_total:' .. session
          if redis.call('EXISTS', total) == 1 then
            redis.call('INCRBY', total, released)
          end
          local active = 'reservation_active:' .. r[3] .. ':' .. r[2]
          if redis.call('GET', active) == ARGV[1] then
            redis.call('DEL', active)
          end
          redis.call('ZREM', KEYS[2], ARGV[1])
          redis.call('HSET', KEYS[1], 'status', ARGV[4], 'releasedAt', ARGV[2])
          redis.call('EXPIRE', KEYS[1], ARGV[3])
          return ARGV[4]
          """,
          String.class);

  // KEYS: 1 restore marker, 2 seat state, 3 session total, then one seat lock per seat and one GA
  // counter per GA line. ARGV: 1 reservationId, 2 seat count, 3 marker seconds, 4 '1' when the GA
  // stock and session total are still deducted for the order, then the seat ids and GA quantities.
  // Takes the seats and stock of a paid order back when they are still free (late payment,
  // booking-reservation-business 3.1). Every check runs before the first write; the marker makes a
  // redelivered payment see its own restore instead of seats it already took.
  private static final RedisScript<String> RESTORE_ORDER_SCRIPT =
      new DefaultRedisScript<>(
          """
          if redis.call('EXISTS', KEYS[1]) == 1 then
            return 'RESTORED'
          end
          local seat_count = tonumber(ARGV[2])
          local ga_count = #KEYS - 3 - seat_count
          local stock_held = ARGV[4] == '1'
          for i = 1, seat_count do
            if redis.call('HGET', KEYS[2], ARGV[4 + i]) ~= 'AVAILABLE' then
              return 'UNAVAILABLE'
            end
            local lock = redis.call('GET', KEYS[3 + i])
            if lock and lock ~= ARGV[1] then
              return 'UNAVAILABLE'
            end
          end
          local total = seat_count
          if not stock_held then
            for j = 1, ga_count do
              local quantity = tonumber(ARGV[4 + seat_count + j])
              local left = redis.call('GET', KEYS[3 + seat_count + j])
              if not left or tonumber(left) < quantity then
                return 'UNAVAILABLE'
              end
              total = total + quantity
            end
          end
          for i = 1, seat_count do
            redis.call('HSET', KEYS[2], ARGV[4 + i], 'SOLD')
            redis.call('DEL', KEYS[3 + i])
          end
          if not stock_held then
            for j = 1, ga_count do
              redis.call('DECRBY', KEYS[3 + seat_count + j], ARGV[4 + seat_count + j])
            end
            if redis.call('EXISTS', KEYS[3]) == 1 then
              redis.call('DECRBY', KEYS[3], total)
            end
          end
          redis.call('SET', KEYS[1], '1', 'EX', ARGV[3])
          return 'RESTORED'
          """,
          String.class);

  // KEYS: 1 session total, then one seat lock per seat and one GA counter per GA line.
  // ARGV: 1 reservationId, 2 seat count, then the GA quantities. Same stock steps as
  // RELEASE_ORDER_SCRIPT, from the order items instead of the reservation. Counters that do not
  // exist are skipped: a later rebuild from PostgreSQL no longer counts the cancelled order.
  private static final RedisScript<Long> RELEASE_ORDER_STOCK_SCRIPT =
      new DefaultRedisScript<>(
          """
          local seat_count = tonumber(ARGV[2])
          local released = seat_count
          for i = 1, seat_count do
            if redis.call('GET', KEYS[1 + i]) == ARGV[1] then
              redis.call('DEL', KEYS[1 + i])
            end
          end
          for j = 1, #KEYS - 1 - seat_count do
            local quantity = tonumber(ARGV[2 + j])
            if redis.call('EXISTS', KEYS[1 + seat_count + j]) == 1 then
              redis.call('INCRBY', KEYS[1 + seat_count + j], quantity)
            end
            released = released + quantity
          end
          if redis.call('EXISTS', KEYS[1]) == 1 then
            redis.call('INCRBY', KEYS[1], released)
          end
          return released
          """,
          Long.class);

  private final StringRedisTemplate redisTemplate;

  public ReservationRedisRepository(StringRedisTemplate redisTemplate) {
    this.redisTemplate = redisTemplate;
  }

  public static String reservationKey(UUID reservationId) {
    return "reservation:" + reservationId;
  }

  public static String activeReservationKey(UUID eventId, UUID accountId) {
    return "reservation_active:" + eventId + ":" + accountId;
  }

  public static String voucherHoldsKey(UUID voucherId) {
    return "voucher_holds:" + voucherId;
  }

  public static String voucherAccountHoldsKey(UUID voucherId, UUID accountId) {
    return "voucher_account_holds:" + voucherId + ":" + accountId;
  }

  /**
   * Locks the seats, deducts the GA stock and stores the reservation in one atomic step.
   *
   * @param holdTtl how long seat locks and the active marker live
   * @param retention how long the reservation stays readable after the hold ends
   */
  public HoldResult hold(
      UUID reservationId,
      UUID accountId,
      UUID eventId,
      String sessionId,
      List<String> seatIds,
      List<GaQuantity> gaItems,
      Instant createdAt,
      Instant expiresAt,
      Duration holdTtl,
      Duration retention,
      String snapshot) {
    List<String> keys = new ArrayList<>();
    keys.add(reservationKey(reservationId));
    keys.add(activeReservationKey(eventId, accountId));
    keys.add(SessionInventoryRedisRepository.seatStateKey(sessionId));
    keys.add(SessionInventoryRedisRepository.totalInventoryKey(sessionId));
    keys.add(EXPIRY_INDEX_KEY);
    for (String seatId : seatIds) {
      keys.add(SessionInventoryRedisRepository.seatLockKey(sessionId, seatId));
    }
    for (GaQuantity item : gaItems) {
      keys.add(SessionInventoryRedisRepository.gaInventoryKey(sessionId, item.ticketTypeId()));
    }

    List<String> gaLines = new ArrayList<>();
    for (GaQuantity item : gaItems) {
      gaLines.add(item.ticketTypeId() + ":" + item.quantity());
    }
    long reservationSeconds = holdTtl.plus(retention).toSeconds();
    List<String> args = new ArrayList<>();
    args.add(reservationId.toString());
    args.add(String.valueOf(holdTtl.toSeconds()));
    args.add(String.valueOf(reservationSeconds));
    args.add(String.valueOf(expiresAt.toEpochMilli()));
    args.add(String.valueOf(seatIds.size()));
    args.add(accountId.toString());
    args.add(eventId.toString());
    args.add(sessionId);
    args.add(String.join(",", seatIds));
    args.add(String.join(",", gaLines));
    args.add(snapshot);
    args.add(String.valueOf(createdAt.toEpochMilli()));
    args.addAll(seatIds);
    for (GaQuantity item : gaItems) {
      args.add(String.valueOf(item.quantity()));
    }

    List<?> reply = redisTemplate.execute(HOLD_SCRIPT, keys, args.toArray());
    if (reply == null || reply.size() < 4) {
      throw new IllegalStateException("Reservation hold script returned no result");
    }
    HoldOutcome outcome = HoldOutcome.valueOf(String.valueOf(reply.get(0)));
    int itemIndex = Integer.parseInt(String.valueOf(reply.get(1)));
    long remaining = Long.parseLong(String.valueOf(reply.get(2)));
    String activeId = String.valueOf(reply.get(3));
    return new HoldResult(outcome, itemIndex, remaining, activeId);
  }

  /**
   * Gives back the stock of a held reservation owned by the account.
   *
   * @return the status after the call, or empty when the reservation is missing or foreign
   */
  public Optional<ReservationStatus> release(
      UUID reservationId, UUID accountId, Instant now, Duration retention) {
    List<String> keys = List.of(reservationKey(reservationId), EXPIRY_INDEX_KEY);
    String result =
        redisTemplate.execute(
            RELEASE_SCRIPT,
            keys,
            reservationId.toString(),
            accountId.toString(),
            String.valueOf(now.toEpochMilli()),
            String.valueOf(retention.toSeconds()));
    if (result == null || "NOT_FOUND".equals(result)) {
      return Optional.empty();
    }
    return Optional.of(ReservationStatus.valueOf(result));
  }

  /** Reads a reservation as stored; its status stays {@code HELD} until it is released. */
  public Optional<StoredReservation> find(UUID reservationId) {
    HashOperations<String, String, String> hash = redisTemplate.opsForHash();
    Map<String, String> fields = hash.entries(reservationKey(reservationId));
    if (fields == null || fields.isEmpty()) {
      return Optional.empty();
    }
    String voucherId = fields.get("voucherId");
    StoredReservation reservation =
        new StoredReservation(
            reservationId,
            ReservationStatus.valueOf(fields.get("status")),
            UUID.fromString(fields.get("accountId")),
            UUID.fromString(fields.get("eventId")),
            fields.get("sessionId"),
            Integer.parseInt(fields.get("quantity")),
            Instant.ofEpochMilli(Long.parseLong(fields.get("expiresAt"))),
            fields.get("snapshot"),
            voucherId == null ? null : UUID.fromString(voucherId),
            fields.get("voucherCode"),
            fields.get("recipient"));
    return Optional.of(reservation);
  }

  /**
   * Holds one use of a voucher for a held reservation until the hold expires, replacing the voucher
   * it held before. PostgreSQL counts are read by the caller; the script adds the uses other
   * reservations hold right now.
   *
   * @param maxUsage total uses allowed, null for unlimited
   * @param usedCount uses already counted on the voucher row
   * @param accountUsedCount uses of the account recorded in {@code voucher_usages}
   * @return {@code UNCHANGED} when the reservation already holds this voucher
   */
  public CheckoutWrite applyVoucher(
      UUID reservationId,
      UUID accountId,
      UUID voucherId,
      String voucherCode,
      Integer maxUsage,
      int usedCount,
      int perAccountLimit,
      long accountUsedCount,
      Instant now) {
    List<String> keys =
        List.of(
            reservationKey(reservationId),
            voucherHoldsKey(voucherId),
            voucherAccountHoldsKey(voucherId, accountId));
    String result =
        redisTemplate.execute(
            APPLY_VOUCHER_SCRIPT,
            keys,
            reservationId.toString(),
            accountId.toString(),
            String.valueOf(now.toEpochMilli()),
            voucherId.toString(),
            voucherCode,
            String.valueOf(maxUsage == null ? -1 : maxUsage),
            String.valueOf(usedCount),
            String.valueOf(perAccountLimit),
            String.valueOf(accountUsedCount));
    return toCheckoutWrite(result, "apply voucher");
  }

  /**
   * Gives back the voucher use of a held reservation.
   *
   * @return {@code UNCHANGED} when the reservation holds no voucher
   */
  public CheckoutWrite removeVoucher(UUID reservationId, UUID accountId, Instant now) {
    String result =
        redisTemplate.execute(
            REMOVE_VOUCHER_SCRIPT,
            List.of(reservationKey(reservationId)),
            reservationId.toString(),
            accountId.toString(),
            String.valueOf(now.toEpochMilli()));
    return toCheckoutWrite(result, "remove voucher");
  }

  /** Stores the ticket recipient of a held reservation, replacing the previous one. */
  public CheckoutWrite saveRecipient(
      UUID reservationId, UUID accountId, String recipientJson, Instant now) {
    String result =
        redisTemplate.execute(
            SAVE_RECIPIENT_SCRIPT,
            List.of(reservationKey(reservationId)),
            accountId.toString(),
            String.valueOf(now.toEpochMilli()),
            recipientJson);
    return toCheckoutWrite(result, "save recipient");
  }

  private static CheckoutWrite toCheckoutWrite(String result, String action) {
    if (result == null) {
      throw new IllegalStateException("Reservation script to " + action + " returned no result");
    }
    return CheckoutWrite.valueOf(result);
  }

  /** The reservation the account currently holds in the event, if its hold has not ended. */
  public Optional<UUID> findActiveReservationId(UUID eventId, UUID accountId) {
    String value = redisTemplate.opsForValue().get(activeReservationKey(eventId, accountId));
    return value == null ? Optional.empty() : Optional.of(UUID.fromString(value));
  }

  /** Marker of an order whose stock a late payment took back, kept for a day. */
  public static String orderRestoreKey(UUID orderId) {
    return "order_restored:" + orderId;
  }

  /**
   * Keeps the seat locks and voucher use of a held reservation for its order until {@code
   * holdUntil}, and drops the active hold marker so the account may hold again.
   *
   * @param holdUntil end of the payment time plus grace and margin
   * @param retention how long the reservation stays readable after {@code holdUntil}
   */
  public OrderHoldWrite holdForOrder(
      UUID reservationId,
      UUID accountId,
      UUID orderId,
      Instant now,
      Instant holdUntil,
      Duration retention) {
    String result =
        redisTemplate.execute(
            ORDER_SCRIPT,
            List.of(reservationKey(reservationId), EXPIRY_INDEX_KEY),
            reservationId.toString(),
            accountId.toString(),
            String.valueOf(now.toEpochMilli()),
            String.valueOf(holdUntil.toEpochMilli()),
            orderId.toString(),
            String.valueOf(retention.toMillis()));
    if (result == null) {
      throw new IllegalStateException("Reservation script to hold for an order returned no result");
    }
    return OrderHoldWrite.valueOf(result);
  }

  /**
   * Pushes back the hold of an ordered reservation.
   *
   * @return false when the reservation is no longer {@code ORDERED}
   */
  public boolean extendOrderHold(
      UUID reservationId, Instant now, Instant holdUntil, Duration retention) {
    Long result =
        redisTemplate.execute(
            EXTEND_ORDER_SCRIPT,
            List.of(reservationKey(reservationId), EXPIRY_INDEX_KEY),
            reservationId.toString(),
            String.valueOf(holdUntil.toEpochMilli()),
            String.valueOf(now.toEpochMilli()),
            String.valueOf(retention.toMillis()));
    return result != null && result == 1L;
  }

  /**
   * Sells the seats of an ordered reservation once its order is paid.
   *
   * @return {@code COMPLETED} when sold now or before; the status found otherwise, or empty when
   *     the reservation no longer exists
   */
  public Optional<ReservationStatus> completeOrder(
      UUID reservationId, Instant now, Duration retention) {
    String result =
        redisTemplate.execute(
            COMPLETE_ORDER_SCRIPT,
            List.of(reservationKey(reservationId), EXPIRY_INDEX_KEY),
            reservationId.toString(),
            String.valueOf(now.toEpochMilli()),
            String.valueOf(retention.toSeconds()));
    if (result == null || "NOT_FOUND".equals(result)) {
      return Optional.empty();
    }
    return Optional.of(ReservationStatus.valueOf(result));
  }

  /**
   * Gives back the stock of an ordered reservation.
   *
   * @param finalStatus status the reservation ends in, {@code EXPIRED} or {@code RELEASED}
   * @return the status after the call, or empty when the reservation no longer exists
   */
  public Optional<ReservationStatus> releaseOrder(
      UUID reservationId, Instant now, Duration retention, ReservationStatus finalStatus) {
    String result =
        redisTemplate.execute(
            RELEASE_ORDER_SCRIPT,
            List.of(reservationKey(reservationId), EXPIRY_INDEX_KEY),
            reservationId.toString(),
            String.valueOf(now.toEpochMilli()),
            String.valueOf(retention.toSeconds()),
            finalStatus.name());
    if (result == null || "NOT_FOUND".equals(result)) {
      return Optional.empty();
    }
    return Optional.of(ReservationStatus.valueOf(result));
  }

  /**
   * Takes the seats and GA stock of a paid order back when nobody else has them.
   *
   * @param stockHeld true when the order still holds its GA stock (it was never cancelled), so only
   *     the seats are checked and sold
   */
  public RestoreOutcome restoreOrder(
      UUID orderId,
      UUID reservationId,
      String sessionId,
      List<String> seatIds,
      List<GaQuantity> gaItems,
      boolean stockHeld) {
    List<String> keys = new ArrayList<>();
    keys.add(orderRestoreKey(orderId));
    keys.add(SessionInventoryRedisRepository.seatStateKey(sessionId));
    keys.add(SessionInventoryRedisRepository.totalInventoryKey(sessionId));
    for (String seatId : seatIds) {
      keys.add(SessionInventoryRedisRepository.seatLockKey(sessionId, seatId));
    }
    for (GaQuantity item : gaItems) {
      keys.add(SessionInventoryRedisRepository.gaInventoryKey(sessionId, item.ticketTypeId()));
    }
    List<String> args = new ArrayList<>();
    args.add(reservationId == null ? "" : reservationId.toString());
    args.add(String.valueOf(seatIds.size()));
    args.add(String.valueOf(Duration.ofDays(1).toSeconds()));
    args.add(stockHeld ? "1" : "0");
    args.addAll(seatIds);
    for (GaQuantity item : gaItems) {
      args.add(String.valueOf(item.quantity()));
    }
    String result = redisTemplate.execute(RESTORE_ORDER_SCRIPT, keys, args.toArray());
    if (result == null) {
      throw new IllegalStateException("Order restore script returned no result");
    }
    return RestoreOutcome.valueOf(result);
  }

  /**
   * Gives back the stock of an unpaid order whose reservation no longer exists, e.g. after Redis
   * lost it and the stock was rebuilt from orders.
   */
  public void releaseOrderStock(
      UUID reservationId, String sessionId, List<String> seatIds, List<GaQuantity> gaItems) {
    List<String> keys = new ArrayList<>();
    keys.add(SessionInventoryRedisRepository.totalInventoryKey(sessionId));
    for (String seatId : seatIds) {
      keys.add(SessionInventoryRedisRepository.seatLockKey(sessionId, seatId));
    }
    List<String> args = new ArrayList<>();
    args.add(reservationId.toString());
    args.add(String.valueOf(seatIds.size()));
    for (GaQuantity item : gaItems) {
      keys.add(SessionInventoryRedisRepository.gaInventoryKey(sessionId, item.ticketTypeId()));
      args.add(String.valueOf(item.quantity()));
    }
    redisTemplate.execute(RELEASE_ORDER_STOCK_SCRIPT, keys, args.toArray());
  }

  /**
   * Claims up to {@code limit} reservations whose hold, or the hold of their order, ended at or
   * before {@code now}: their score moves to {@code now + lease}, so the other Booking instances
   * claim different ones. Handling a reservation removes it from the index; one left behind by a
   * stopped instance is due again when the lease ends.
   */
  public List<UUID> claimExpiredIds(Instant now, int limit, Duration lease) {
    List<?> members =
        redisTemplate.execute(
            CLAIM_EXPIRED_SCRIPT,
            List.of(EXPIRY_INDEX_KEY),
            String.valueOf(now.toEpochMilli()),
            String.valueOf(limit),
            String.valueOf(now.plus(lease).toEpochMilli()));
    List<UUID> ids = new ArrayList<>();
    if (members == null) {
      return ids;
    }
    for (Object member : members) {
      ids.add(UUID.fromString(member.toString()));
    }
    return ids;
  }

  /**
   * Claims one unpaid order for the expiry worker of this instance until the lease ends.
   *
   * @return false when another instance holds the claim
   */
  public boolean claimOrderExpiry(UUID orderId, Duration lease) {
    return Boolean.TRUE.equals(
        redisTemplate.opsForValue().setIfAbsent(ORDER_EXPIRY_CLAIM_PREFIX + orderId, "1", lease));
  }

  /** Stops watching a reservation that needs no more work from the expiry worker. */
  public void removeFromExpiryIndex(UUID reservationId) {
    redisTemplate.opsForZSet().remove(EXPIRY_INDEX_KEY, reservationId.toString());
  }
}
