package com.tickeasy.booking.repository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.data.redis.core.script.DefaultRedisScript;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Repository;

/**
 * Sale data of each session whose event has its waiting room turned on, read by the Gateway waiting
 * room (booking-reservation-business.md 4): hash {@code event_waiting_room:{sessionId}} with {@code
 * eventId}, {@code saleStartAt} (epoch milliseconds) and {@code cancelled} ({@code 1} once the
 * session is cancelled). The key is absent for sessions of other events.
 */
@Repository
public class EventWaitingRoomRedisRepository {

  // Only marks sessions that already have the hash, so a cancellation never turns the waiting
  // room on for an event that does not use it.
  private static final RedisScript<Long> MARK_CANCELLED =
      new DefaultRedisScript<>(
          """
          local marked = 0
          for i = 1, #KEYS do
            if redis.call('EXISTS', KEYS[i]) == 1 then
              redis.call('HSET', KEYS[i], 'cancelled', '1')
              marked = marked + 1
            end
          end
          return marked
          """,
          Long.class);

  private final StringRedisTemplate redisTemplate;

  public EventWaitingRoomRedisRepository(StringRedisTemplate redisTemplate) {
    this.redisTemplate = redisTemplate;
  }

  public static String eventWaitingRoomKey(String sessionId) {
    return "event_waiting_room:" + sessionId;
  }

  /**
   * Publishes the sale data of a session whose event has its waiting room turned on.
   *
   * @param cancelled whether the session is cancelled; a cancellation is never undone
   */
  public void save(String sessionId, String eventId, Instant saleStartAt, boolean cancelled) {
    String key = eventWaitingRoomKey(sessionId);
    redisTemplate
        .opsForHash()
        .putAll(
            key,
            Map.of("eventId", eventId, "saleStartAt", String.valueOf(saleStartAt.toEpochMilli())));
    if (cancelled) {
      redisTemplate.opsForHash().put(key, "cancelled", "1");
    }
  }

  /** Removes the sale data of sessions whose event no longer uses the waiting room. */
  public void delete(Collection<String> sessionIds) {
    if (!sessionIds.isEmpty()) {
      redisTemplate.delete(
          sessionIds.stream().map(EventWaitingRoomRedisRepository::eventWaitingRoomKey).toList());
    }
  }

  /** Marks sessions cancelled so the Gateway closes their queues. */
  public void markCancelled(Collection<String> sessionIds) {
    if (!sessionIds.isEmpty()) {
      List<String> keys =
          sessionIds.stream().map(EventWaitingRoomRedisRepository::eventWaitingRoomKey).toList();
      redisTemplate.execute(MARK_CANCELLED, keys);
    }
  }
}
