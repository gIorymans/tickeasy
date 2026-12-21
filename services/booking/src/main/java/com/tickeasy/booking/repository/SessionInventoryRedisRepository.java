package com.tickeasy.booking.repository;

import com.tickeasy.common.enums.SeatStatus;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.data.redis.core.HashOperations;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Repository;

/**
 * Sellable stock of each session in Redis (booking-service.md 2.1). Values are plain strings, not
 * the JSON of {@code RedisService}, because reservation Lua scripts and the Gateway waiting room
 * read them as numbers and literals.
 *
 * <p>Keys per session: {@code inventory_ga:{sessionId}:{ticketTypeId}} (GA tickets left), {@code
 * seat_state:{sessionId}} (hash seatId to {@code AVAILABLE} or {@code SOLD}; holds stay in {@code
 * seat_lock:{sessionId}:{seatId}} with a TTL) and {@code inventory_total:{sessionId}} (tickets left
 * across ticket types, read by the Gateway).
 */
@Repository
public class SessionInventoryRedisRepository {

  public static final String SEAT_AVAILABLE = "AVAILABLE";

  private static final int SEAT_BATCH_SIZE = 500;

  // Sets the counter on first sight; afterwards only shifts it by the quantity change, so
  // tickets already held or sold stay deducted.
  private static final RedisScript<Long> INIT_OR_ADJUST_COUNTER =
      new DefaultRedisScript<>(
          """
          if redis.call('EXISTS', KEYS[1]) == 0 then
            redis.call('SET', KEYS[1], ARGV[1])
            return tonumber(ARGV[1])
          end
          return redis.call('INCRBY', KEYS[1], ARGV[2])
          """,
          Long.class);

  // HSETNX never overwrites a seat that is already SOLD.
  private static final RedisScript<Long> ADD_AVAILABLE_SEATS =
      new DefaultRedisScript<>(
          """
          local added = 0
          for i = 1, #ARGV do
            added = added + redis.call('HSETNX', KEYS[1], ARGV[i], 'AVAILABLE')
          end
          return added
          """,
          Long.class);

  // KEYS: 1 session total, 2 seat state. ARGV: 1 sessionId, 2 total, 3 GA line count, 4 available
  // seat count, 5 sold seat count, 6 held seat count, then (ticketTypeId, left) per GA line, the
  // available seat ids, the sold seat ids and (seatId, reservationId, lock end ms) per held seat.
  // The total is written last and checked first, so the whole stock appears at once and only the
  // first of several instances rebuilding the same session writes it.
  private static final RedisScript<Long> REBUILD_SCRIPT =
      new DefaultRedisScript<>(
          """
          if redis.call('EXISTS', KEYS[1]) == 1 then
            return 0
          end
          local session = ARGV[1]
          local i = 7
          redis.call('DEL', KEYS[2])
          for _ = 1, tonumber(ARGV[3]) do
            redis.call('SET', 'inventory_ga:' .. session .. ':' .. ARGV[i], ARGV[i + 1])
            i = i + 2
          end
          for _ = 1, tonumber(ARGV[4]) do
            redis.call('HSET', KEYS[2], ARGV[i], 'AVAILABLE')
            i = i + 1
          end
          for _ = 1, tonumber(ARGV[5]) do
            redis.call('HSET', KEYS[2], ARGV[i], 'SOLD')
            i = i + 1
          end
          for _ = 1, tonumber(ARGV[6]) do
            redis.call('HSET', KEYS[2], ARGV[i], 'AVAILABLE')
            redis.call('SET', 'seat_lock:' .. session .. ':' .. ARGV[i], ARGV[i + 1],
              'PXAT', ARGV[i + 2])
            i = i + 3
          end
          redis.call('SET', KEYS[1], ARGV[2])
          return 1
          """,
          Long.class);

  /** Seat of an unpaid order, locked for its reservation until the order may still be paid. */
  public record HeldSeat(String seatId, String reservationId, Instant lockedUntil) {}

  private final StringRedisTemplate redisTemplate;

  public SessionInventoryRedisRepository(StringRedisTemplate redisTemplate) {
    this.redisTemplate = redisTemplate;
  }

  public static String gaInventoryKey(String sessionId, String ticketTypeId) {
    return "inventory_ga:" + sessionId + ":" + ticketTypeId;
  }

  public static String seatStateKey(String sessionId) {
    return "seat_state:" + sessionId;
  }

  public static String totalInventoryKey(String sessionId) {
    return "inventory_total:" + sessionId;
  }

  /** Lock of a held seat; its value is the reservation id and it expires with the hold. */
  public static String seatLockKey(String sessionId, String seatId) {
    return "seat_lock:" + sessionId + ":" + seatId;
  }

  /**
   * Live state of a seat from its stored state and lock. A seat without a stored state has no stock
   * yet, so it is shown as taken rather than offered.
   */
  public static SeatStatus seatStatus(String state, String lock) {
    if (!SEAT_AVAILABLE.equals(state)) {
      return SeatStatus.SOLD;
    }
    return lock == null ? SeatStatus.AVAILABLE : SeatStatus.HELD;
  }

  /**
   * Initializes the GA counter of a ticket type in a session, or shifts it by {@code delta} when it
   * already exists.
   *
   * @return the counter after the change
   */
  public long initOrAdjustGaInventory(
      String sessionId, String ticketTypeId, long initial, long delta) {
    return initOrAdjust(gaInventoryKey(sessionId, ticketTypeId), initial, delta);
  }

  /** Same as {@link #initOrAdjustGaInventory} for the session total read by the Gateway. */
  public long initOrAdjustTotalInventory(String sessionId, long initial, long delta) {
    return initOrAdjust(totalInventoryKey(sessionId), initial, delta);
  }

  /**
   * Marks seats {@code AVAILABLE} unless they already have a state.
   *
   * @return number of seats newly added
   */
  public long addAvailableSeats(String sessionId, List<String> seatIds) {
    List<String> keys = List.of(seatStateKey(sessionId));
    long added = 0;
    for (int from = 0; from < seatIds.size(); from += SEAT_BATCH_SIZE) {
      int to = Math.min(from + SEAT_BATCH_SIZE, seatIds.size());
      List<String> batch = new ArrayList<>(seatIds.subList(from, to));
      Long result = redisTemplate.execute(ADD_AVAILABLE_SEATS, keys, batch.toArray());
      added += result == null ? 0 : result;
    }
    return added;
  }

  /**
   * Reads the tickets left of sessions.
   *
   * @return the total of each session, in order; null where the session has no stock in Redis
   */
  public List<String> findTotalInventory(List<String> sessionIds) {
    List<String> keys = new ArrayList<>();
    for (String sessionId : sessionIds) {
      keys.add(totalInventoryKey(sessionId));
    }
    return multiGet(keys);
  }

  /**
   * Writes the whole stock of a session that has none in Redis.
   *
   * @param total tickets left across ticket types, the value of {@code inventory_total}
   * @param gaLeft GA tickets left per ticket type id
   * @return false when the session already has stock, which is then left untouched
   */
  public boolean rebuild(
      String sessionId,
      long total,
      Map<String, Long> gaLeft,
      List<String> availableSeatIds,
      List<String> soldSeatIds,
      List<HeldSeat> heldSeats) {
    List<String> args = new ArrayList<>();
    args.add(sessionId);
    args.add(String.valueOf(total));
    args.add(String.valueOf(gaLeft.size()));
    args.add(String.valueOf(availableSeatIds.size()));
    args.add(String.valueOf(soldSeatIds.size()));
    args.add(String.valueOf(heldSeats.size()));
    for (Map.Entry<String, Long> entry : gaLeft.entrySet()) {
      args.add(entry.getKey());
      args.add(String.valueOf(entry.getValue()));
    }
    args.addAll(availableSeatIds);
    args.addAll(soldSeatIds);
    for (HeldSeat seat : heldSeats) {
      args.add(seat.seatId());
      args.add(seat.reservationId());
      args.add(String.valueOf(seat.lockedUntil().toEpochMilli()));
    }
    Long written =
        redisTemplate.execute(
            REBUILD_SCRIPT,
            List.of(totalInventoryKey(sessionId), seatStateKey(sessionId)),
            args.toArray());
    return written != null && written == 1L;
  }

  /**
   * Reads the GA tickets left per ticket type.
   *
   * @return the counter of each id, in order; null where the counter does not exist
   */
  public List<Long> findGaInventory(String sessionId, List<String> ticketTypeIds) {
    List<String> keys = new ArrayList<>();
    for (String ticketTypeId : ticketTypeIds) {
      keys.add(gaInventoryKey(sessionId, ticketTypeId));
    }
    List<String> values = multiGet(keys);
    List<Long> result = new ArrayList<>();
    for (String value : values) {
      result.add(value == null ? null : Long.valueOf(value));
    }
    return result;
  }

  /**
   * Reads the stored state of seats, {@code AVAILABLE} or {@code SOLD}.
   *
   * @return the state of each id, in order; null for a seat the session does not sell
   */
  public List<String> findSeatStates(String sessionId, List<String> seatIds) {
    if (seatIds.isEmpty()) {
      return List.of();
    }
    HashOperations<String, String, String> hash = redisTemplate.opsForHash();
    List<String> states = hash.multiGet(seatStateKey(sessionId), seatIds);
    return states == null ? nulls(seatIds.size()) : states;
  }

  /**
   * Reads the seat locks of a session.
   *
   * @return the reservation id holding each seat, in order; null for a seat nobody holds
   */
  public List<String> findSeatLocks(String sessionId, List<String> seatIds) {
    List<String> keys = new ArrayList<>();
    for (String seatId : seatIds) {
      keys.add(seatLockKey(sessionId, seatId));
    }
    return multiGet(keys);
  }

  private List<String> multiGet(List<String> keys) {
    if (keys.isEmpty()) {
      return List.of();
    }
    List<String> values = redisTemplate.opsForValue().multiGet(keys);
    return values == null ? nulls(keys.size()) : values;
  }

  private static List<String> nulls(int size) {
    List<String> result = new ArrayList<>();
    for (int i = 0; i < size; i++) {
      result.add(null);
    }
    return result;
  }

  private long initOrAdjust(String key, long initial, long delta) {
    Long result =
        redisTemplate.execute(
            INIT_OR_ADJUST_COUNTER, List.of(key), String.valueOf(initial), String.valueOf(delta));
    return result == null ? 0 : result;
  }
}
