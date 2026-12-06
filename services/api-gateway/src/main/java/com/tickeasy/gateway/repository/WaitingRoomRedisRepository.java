package com.tickeasy.gateway.repository;

import com.tickeasy.gateway.config.WaitingRoomProperties;
import com.tickeasy.gateway.model.enums.WaitingRoomMode;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.springframework.data.redis.core.ReactiveStringRedisTemplate;
import org.springframework.data.redis.core.script.RedisScript;
import org.springframework.stereotype.Repository;
import org.springframework.util.StringUtils;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

/**
 * Waiting room state in Redis. Every change spanning several keys runs in one Lua script, so
 * gateway instances never observe a half-applied join or admission.
 *
 * <p>Keys per session: {@code waiting_room:state:{sessionId}} (hash: mode, seq, admittedSeq,
 * soldOutSeq, lastAdmitAt), {@code waiting_room:queue:{sessionId}} (sorted set of entry ids scored
 * by a per-session sequence for strict FIFO), {@code waiting_room:alerts:{sessionId}} (firing
 * SigNoz alerts scored by last firing time, backdated once resolved). Global alerts live in {@code
 * waiting_room:global_alerts}. Entries and passes live in {@code waiting_room:entry:{entryId}} and
 * {@code waiting_room:pass:{passId}}; inventory is read from {@code inventory_total:{sessionId}},
 * which Booking maintains.
 */
@Repository
public class WaitingRoomRedisRepository {

  private static final String ACTIVE_SESSIONS_KEY = "waiting_room:active_sessions";

  private static final String LIBRARY =
      """
      local ACTIVE_SESSIONS = 'waiting_room:active_sessions'
      local GLOBAL_ALERTS = 'waiting_room:global_alerts'
      local function str(n) return string.format('%.0f', n) end
      local function now_ms()
        local t = redis.call('TIME')
        return tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
      end
      local function state_key(sid) return 'waiting_room:state:' .. sid end
      local function queue_key(sid) return 'waiting_room:queue:' .. sid end
      local function alerts_key(sid) return 'waiting_room:alerts:' .. sid end
      local function entry_key(id) return 'waiting_room:entry:' .. id end
      local function pass_key(id) return 'waiting_room:pass:' .. id end
      local function user_entry_key(sid, acc) return 'waiting_room:user_entry:' .. sid .. ':' .. acc end
      local function inventory_key(sid) return 'inventory_total:' .. sid end
      local function remaining_of(sid) return redis.call('GET', inventory_key(sid)) or '' end

      local function session_state(sid, now, alert_expiry_ms)
        local since = str(now - alert_expiry_ms)
        local mode = redis.call('HGET', state_key(sid), 'mode') or 'AUTO'
        local queued = redis.call('ZCARD', queue_key(sid))
        local session_alerts = redis.call('ZCOUNT', alerts_key(sid), since, '+inf')
        local global_alerts = redis.call('ZCOUNT', GLOBAL_ALERTS, since, '+inf')
        -- In AUTO mode a non-empty queue keeps the room on after alerts resolve (drain mode),
        -- so queued buyers are not overtaken by newcomers.
        local enabled = mode == 'ON'
          or (mode == 'AUTO' and (session_alerts + global_alerts + queued) > 0)
        return {mode, enabled and '1' or '0', str(queued), str(session_alerts),
          str(global_alerts), remaining_of(sid)}
      end

      -- Buyers let in straight from join during the current admission window. The batch of the
      -- same window admits that many fewer, so the room never lets more than one batch through
      -- per interval however buyers arrive.
      local function direct_window(sid, now, interval)
        local window = math.floor(now / interval) * interval
        local d = redis.call('HMGET', state_key(sid), 'directWindow', 'directCount')
        if tonumber(d[1] or '-1') ~= window then return window, 0 end
        return window, tonumber(d[2] or '0')
      end

      -- {status, entryId, sessionId, accountId, position, seq, passId, passExpiresAt, remaining}
      local function entry_view(entry_id)
        local e = redis.call('HMGET', entry_key(entry_id),
          'status', 'sessionId', 'accountId', 'seq', 'passId', 'passExpiresAt')
        if not e[1] then return {'NOT_FOUND', entry_id, '', '', '', '', '', '', ''} end
        local status = e[1]
        local position = ''
        if status == 'WAITING' then
          local rank = redis.call('ZRANK', queue_key(e[2]), entry_id)
          -- Admission updates the entry in the same script that pops it, so a waiting entry
          -- missing from the queue can only have been dropped when the session sold out.
          if rank then position = str(rank + 1) else status = 'SOLD_OUT' end
        elseif status == 'ADMITTED' and (not e[5] or redis.call('EXISTS', pass_key(e[5])) == 0) then
          status = 'EXPIRED'
        end
        return {status, entry_id, e[2], e[3], position, e[4] or '', e[5] or '', e[6] or '',
          remaining_of(e[2])}
      end
      """;

  private static final RedisScript<List<String>> JOIN_SCRIPT =
      script(
          """
          local sid, acc, new_entry, new_pass = ARGV[1], ARGV[2], ARGV[3], ARGV[4]
          local pass_ttl, entry_ttl = tonumber(ARGV[5]), tonumber(ARGV[6])
          local admitted_ttl, alert_expiry = tonumber(ARGV[7]), tonumber(ARGV[8])
          local batch, interval = tonumber(ARGV[9]), tonumber(ARGV[10])
          local ue = user_entry_key(sid, acc)

          local function admit_now(now)
            local pk = pass_key(new_pass)
            redis.call('HSET', pk, 'accountId', acc, 'sessionId', sid)
            redis.call('EXPIRE', pk, pass_ttl)
            redis.call('HSET', entry_key(new_entry), 'status', 'ADMITTED', 'sessionId', sid,
              'accountId', acc, 'passId', new_pass, 'passExpiresAt', str(now + pass_ttl * 1000),
              'createdAt', str(now))
            redis.call('EXPIRE', entry_key(new_entry), admitted_ttl)
            redis.call('SET', ue, new_entry, 'EX', admitted_ttl)
          end

          -- One live entry per buyer and session: reloads and extra tabs get the same entry
          -- instead of a second place in the queue.
          local existing = redis.call('GET', ue)
          if existing then
            local view = entry_view(existing)
            if view[1] == 'WAITING' or view[1] == 'ADMITTED' then
              table.insert(view, 1, 'EXISTING')
              return view
            end
          end

          local now = now_ms()
          local state = session_state(sid, now, alert_expiry)
          if state[2] == '0' then
            admit_now(now)
          else
            local remaining = tonumber(state[6])
            if remaining and remaining <= 0 then
              return {'SOLD_OUT', 'SOLD_OUT', '', sid, acc, '', '', '', '', state[6]}
            end
            -- Nobody is waiting and this window's batch still has room: queueing would only make
            -- the buyer wait for the next tick, so the pass is issued now and counted in the batch.
            local window, used = direct_window(sid, now, interval)
            if state[3] == '0' and used < batch then
              redis.call('HSET', state_key(sid), 'directWindow', str(window),
                'directCount', str(used + 1))
              admit_now(now)
              local view = entry_view(new_entry)
              table.insert(view, 1, 'CREATED')
              return view
            end
            local seq = redis.call('HINCRBY', state_key(sid), 'seq', 1)
            redis.call('ZADD', queue_key(sid), seq, new_entry)
            redis.call('HSET', entry_key(new_entry), 'status', 'WAITING', 'sessionId', sid,
              'accountId', acc, 'seq', str(seq), 'createdAt', str(now))
            redis.call('EXPIRE', entry_key(new_entry), entry_ttl)
            redis.call('SET', ue, new_entry, 'EX', entry_ttl)
            redis.call('SADD', ACTIVE_SESSIONS, sid)
          end

          local view = entry_view(new_entry)
          table.insert(view, 1, 'CREATED')
          return view
          """);

  private static final RedisScript<List<String>> ENTRY_SCRIPT =
      script("return entry_view(ARGV[1])");

  private static final RedisScript<List<String>> ADMIT_SCRIPT =
      script(
          """
          local sid, batch, interval = ARGV[1], tonumber(ARGV[2]), tonumber(ARGV[3])
          local pass_ttl, admitted_ttl = tonumber(ARGV[4]), tonumber(ARGV[5])
          local sk, qk = state_key(sid), queue_key(sid)
          local now = now_ms()

          -- Every instance runs this script; the timestamp lets only one batch through per
          -- interval regardless of how many instances call it.
          local last = tonumber(redis.call('HGET', sk, 'lastAdmitAt') or '0')
          if now - last < interval then return {'SKIPPED', '0'} end
          -- The next batch is due one interval after the previous due time, not after this tick,
          -- so a tick that lands just short of the interval does not push every later batch back.
          -- After a pause longer than one interval the cadence restarts from now.
          local due = last + interval
          redis.call('HSET', sk, 'lastAdmitAt', str(now - due < interval and due or now))

          if redis.call('ZCARD', qk) == 0 then
            redis.call('SREM', ACTIVE_SESSIONS, sid)
            return {'IDLE', '0'}
          end

          local remaining = tonumber(remaining_of(sid))
          if remaining and remaining <= 0 then
            redis.call('HSET', sk, 'soldOutSeq', redis.call('HGET', sk, 'seq') or '0')
            redis.call('DEL', qk)
            redis.call('SREM', ACTIVE_SESSIONS, sid)
            return {'SOLD_OUT', '0'}
          end

          local _, direct = direct_window(sid, now, interval)
          if direct >= batch then return {'ADMITTED', '0'} end
          local popped = redis.call('ZPOPMIN', qk, batch - direct)
          local admitted = 0
          local last_seq = nil
          for i = 1, #popped, 2 do
            local entry_id = popped[i]
            last_seq = popped[i + 1]
            local ek = entry_key(entry_id)
            local acc = redis.call('HGET', ek, 'accountId')
            -- An expired entry belongs to a buyer who left long ago; it gets no pass.
            if acc then
              admitted = admitted + 1
              local pass_id = ARGV[5 + admitted]
              local pk = pass_key(pass_id)
              redis.call('HSET', pk, 'accountId', acc, 'sessionId', sid)
              redis.call('EXPIRE', pk, pass_ttl)
              redis.call('HSET', ek, 'status', 'ADMITTED', 'passId', pass_id,
                'passExpiresAt', str(now + pass_ttl * 1000))
              redis.call('EXPIRE', ek, admitted_ttl)
              redis.call('EXPIRE', user_entry_key(sid, acc), admitted_ttl)
            end
          end
          if last_seq then redis.call('HSET', sk, 'admittedSeq', last_seq) end
          if redis.call('ZCARD', qk) == 0 then redis.call('SREM', ACTIVE_SESSIONS, sid) end
          return {'ADMITTED', str(admitted)}
          """);

  private static final RedisScript<List<String>> SNAPSHOT_SCRIPT =
      script(
          """
          local s = redis.call('HMGET', state_key(ARGV[1]), 'admittedSeq', 'soldOutSeq')
          return {s[1] or '0', s[2] or '0', remaining_of(ARGV[1])}
          """);

  private static final RedisScript<List<String>> STATE_SCRIPT =
      script("return session_state(ARGV[1], now_ms(), tonumber(ARGV[2]))");

  private static final RedisScript<List<String>> ADMISSION_SCRIPT =
      script(
          """
          local sid, acc, pass = ARGV[1], ARGV[2], ARGV[3]
          if session_state(sid, now_ms(), tonumber(ARGV[4]))[2] == '0' then return {'1'} end
          if pass == '' then return {'0'} end
          local p = redis.call('HMGET', pass_key(pass), 'accountId', 'sessionId')
          return {(p[1] == acc and p[2] == sid) and '1' or '0'}
          """);

  private static final RedisScript<List<String>> CONSUME_PASS_SCRIPT =
      script(
          """
          local sid, acc, pass = ARGV[1], ARGV[2], ARGV[3]
          local p = redis.call('HMGET', pass_key(pass), 'accountId', 'sessionId')
          if p[1] ~= acc or p[2] ~= sid then return {'0'} end
          redis.call('DEL', pass_key(pass))
          return {'1'}
          """);

  private static final RedisScript<List<String>> MODE_SCRIPT =
      script(
          """
          local sid, mode, acc = ARGV[1], ARGV[2], ARGV[3]
          local now = now_ms()
          redis.call('HSET', state_key(sid), 'mode', mode, 'modeUpdatedBy', acc,
            'modeUpdatedAt', str(now))
          if redis.call('ZCARD', queue_key(sid)) > 0 then
            redis.call('SADD', ACTIVE_SESSIONS, sid)
          end
          return session_state(sid, now, tonumber(ARGV[4]))
          """);

  private static final RedisScript<List<String>> ALERT_SCRIPT =
      script(
          """
          local sid, alert, firing = ARGV[1], ARGV[2], ARGV[3] == '1'
          local key = sid == '' and GLOBAL_ALERTS or alerts_key(sid)
          local now, expiry, hold = now_ms(), tonumber(ARGV[4]), tonumber(ARGV[5])
          if firing then
            redis.call('ZADD', key, str(now), alert)
          else
            -- Backdates the score so the alert expires once the hold has passed. Unknown alerts
            -- stay absent and a repeated notification never extends the hold.
            local score = redis.call('ZSCORE', key, alert)
            local hold_score = now - expiry + hold
            if score and tonumber(score) > hold_score then
              redis.call('ZADD', key, str(hold_score), alert)
            end
          end
          redis.call('ZREMRANGEBYSCORE', key, '-inf', '(' .. str(now - expiry))
          return {'OK'}
          """);

  private final ReactiveStringRedisTemplate redisTemplate;
  private final WaitingRoomProperties properties;

  public WaitingRoomRedisRepository(
      ReactiveStringRedisTemplate redisTemplate, WaitingRoomProperties properties) {
    this.redisTemplate = redisTemplate;
    this.properties = properties;
  }

  /**
   * Puts the buyer into the session's waiting room, or returns the buyer's live entry.
   *
   * <p>When the room is off the entry is admitted at once with a fresh pass. When it is on, a buyer
   * who finds the queue empty is also admitted at once while the current admission window still has
   * room (counted against that window's batch); otherwise the buyer is queued. When it is on and
   * inventory is known to be zero, no entry is created.
   *
   * @param sessionId event session id
   * @param accountId buyer account id
   * @return outcome and the resulting entry view
   */
  public Mono<JoinResult> join(String sessionId, String accountId) {
    List<String> args =
        List.of(
            sessionId,
            accountId,
            UUID.randomUUID().toString(),
            UUID.randomUUID().toString(),
            seconds(properties.getPassTtl()),
            seconds(properties.getEntryTtl()),
            seconds(properties.getAdmittedEntryTtl()),
            String.valueOf(properties.getAlertExpiry().toMillis()),
            String.valueOf(properties.getAdmissionBatchSize()),
            String.valueOf(properties.getAdmissionInterval().toMillis()));
    return run(JOIN_SCRIPT, args)
        .map(values -> new JoinResult(values.get(0), EntryView.of(values.subList(1, 10))));
  }

  /**
   * Reads one entry with its live queue position and pass validity.
   *
   * @param entryId entry id
   * @return entry view, empty when the entry does not exist or has expired
   */
  public Mono<EntryView> findEntry(String entryId) {
    return run(ENTRY_SCRIPT, List.of(entryId))
        .filter(values -> !"NOT_FOUND".equals(values.get(0)))
        .map(EntryView::of);
  }

  /**
   * Reads the session counters every waiting entry needs to work out its own position.
   *
   * @param sessionId event session id
   * @return admission and sold-out sequence marks with the remaining inventory
   */
  public Mono<SessionSnapshot> findSessionSnapshot(String sessionId) {
    return run(SNAPSHOT_SCRIPT, List.of(sessionId))
        .map(
            values ->
                new SessionSnapshot(
                    Long.parseLong(values.get(0)),
                    Long.parseLong(values.get(1)),
                    toLong(values.get(2))));
  }

  /**
   * Lists sessions that may have buyers queued.
   *
   * @return session ids
   */
  public Flux<String> findActiveSessions() {
    return redisTemplate.opsForSet().members(ACTIVE_SESSIONS_KEY);
  }

  /**
   * Admits the next batch of the session's queue unless another instance did within the admission
   * interval. Closes the queue instead when inventory is known to be zero.
   *
   * @param sessionId event session id
   * @return outcome ({@code ADMITTED}, {@code SKIPPED}, {@code IDLE}, {@code SOLD_OUT}) and the
   *     number of passes issued
   */
  public Mono<AdmissionResult> admitBatch(String sessionId) {
    int batchSize = properties.getAdmissionBatchSize();
    List<String> args = new ArrayList<>(5 + batchSize);
    args.add(sessionId);
    args.add(String.valueOf(batchSize));
    args.add(String.valueOf(properties.getAdmissionInterval().toMillis()));
    args.add(seconds(properties.getPassTtl()));
    args.add(seconds(properties.getAdmittedEntryTtl()));
    for (int i = 0; i < batchSize; i++) {
      args.add(UUID.randomUUID().toString());
    }
    return run(ADMIT_SCRIPT, args)
        .map(values -> new AdmissionResult(values.get(0), Integer.parseInt(values.get(1))));
  }

  /**
   * Reads the waiting room state of a session.
   *
   * @param sessionId event session id
   * @return mode, effective state, queue length and alert counts
   */
  public Mono<SessionState> findSessionState(String sessionId) {
    return run(
            STATE_SCRIPT,
            List.of(sessionId, String.valueOf(properties.getAlertExpiry().toMillis())))
        .map(SessionState::of);
  }

  /**
   * Tells whether an account may book a session: the room is off, or the pass was issued to this
   * account for this session and has not expired.
   *
   * @param sessionId event session id
   * @param accountId buyer account id
   * @param passId queue pass sent by the buyer, or {@code null} when none
   * @return {@code true} when the account may book
   */
  public Mono<Boolean> hasAdmission(String sessionId, String accountId, String passId) {
    return run(
            ADMISSION_SCRIPT,
            List.of(
                sessionId,
                accountId,
                passId == null ? "" : passId,
                String.valueOf(properties.getAlertExpiry().toMillis())))
        .map(values -> "1".equals(values.get(0)));
  }

  /**
   * Deletes a pass issued to this account for this session.
   *
   * @param sessionId event session id
   * @param accountId buyer account id
   * @param passId queue pass id
   * @return {@code true} when the pass existed and was deleted
   */
  public Mono<Boolean> consumePass(String sessionId, String accountId, String passId) {
    return run(CONSUME_PASS_SCRIPT, List.of(sessionId, accountId, passId))
        .map(values -> "1".equals(values.get(0)));
  }

  /**
   * Sets the manual mode of a session and records who changed it.
   *
   * @param sessionId event session id
   * @param mode new mode
   * @param accountId account making the change
   * @return state after the change
   */
  public Mono<SessionState> updateMode(String sessionId, WaitingRoomMode mode, String accountId) {
    return run(
            MODE_SCRIPT,
            List.of(
                sessionId,
                mode.name(),
                accountId,
                String.valueOf(properties.getAlertExpiry().toMillis())))
        .map(SessionState::of);
  }

  /**
   * Records a SigNoz alert as firing or resolved. A resolved alert keeps counting as firing for the
   * configured recovery hold.
   *
   * @param sessionId event session id, or {@code null} for a platform-wide alert
   * @param alertKey identity of the alert, stable across its firing and resolved notifications
   * @param firing {@code true} when firing, {@code false} when resolved
   * @return completion signal
   */
  public Mono<Void> recordAlert(String sessionId, String alertKey, boolean firing) {
    List<String> args =
        List.of(
            StringUtils.hasText(sessionId) ? sessionId : "",
            alertKey,
            firing ? "1" : "0",
            String.valueOf(properties.getAlertExpiry().toMillis()),
            String.valueOf(properties.getAlertRecoveryHold().toMillis()));
    return run(ALERT_SCRIPT, args).then();
  }

  @SuppressWarnings({"unchecked", "rawtypes"})
  private static RedisScript<List<String>> script(String body) {
    return (RedisScript) RedisScript.of(LIBRARY + body, List.class);
  }

  private Mono<List<String>> run(RedisScript<List<String>> script, List<String> args) {
    return redisTemplate
        .execute(script, List.of(), args)
        .reduce(
            new ArrayList<String>(),
            (values, chunk) -> {
              values.addAll(chunk);
              return values;
            });
  }

  private static String seconds(Duration duration) {
    return String.valueOf(Math.max(1, duration.toSeconds()));
  }

  private static Long toLong(String value) {
    return StringUtils.hasText(value) ? Long.valueOf(value) : null;
  }

  /**
   * Result of {@link #join}.
   *
   * @param outcome {@code CREATED}, {@code EXISTING} or {@code SOLD_OUT}
   * @param entry entry view; its id is {@code null} when the outcome is {@code SOLD_OUT}
   */
  public record JoinResult(String outcome, EntryView entry) {

    public boolean created() {
      return "CREATED".equals(outcome);
    }
  }

  /**
   * Entry as stored in Redis, with live position and pass validity.
   *
   * @param status {@code WAITING}, {@code ADMITTED}, {@code SOLD_OUT} or {@code EXPIRED}
   * @param position 1-based position in the queue while waiting, otherwise {@code null}
   * @param seq queue sequence number, {@code null} for entries admitted without queueing
   * @param passExpiresAtMillis pass expiry as epoch milliseconds
   * @param remainingTickets inventory left, {@code null} when Booking has not published it
   */
  public record EntryView(
      String status,
      String entryId,
      String sessionId,
      String accountId,
      Long position,
      Long seq,
      String passId,
      Long passExpiresAtMillis,
      Long remainingTickets) {

    static EntryView of(List<String> values) {
      return new EntryView(
          values.get(0),
          StringUtils.hasText(values.get(1)) ? values.get(1) : null,
          values.get(2),
          values.get(3),
          toLong(values.get(4)),
          toLong(values.get(5)),
          StringUtils.hasText(values.get(6)) ? values.get(6) : null,
          toLong(values.get(7)),
          toLong(values.get(8)));
    }

    public EntryView withPosition(Long position, Long remainingTickets) {
      return new EntryView(
          status,
          entryId,
          sessionId,
          accountId,
          position,
          seq,
          passId,
          passExpiresAtMillis,
          remainingTickets);
    }
  }

  /**
   * Session counters shared by all SSE clients of a session.
   *
   * @param admittedSeq sequence of the last entry popped by an admission batch
   * @param soldOutSeq last sequence issued when the queue was closed for lack of inventory
   * @param remainingTickets inventory left, {@code null} when unknown
   */
  public record SessionSnapshot(long admittedSeq, long soldOutSeq, Long remainingTickets) {

    /** Highest sequence no longer in the queue; entries above it are still waiting. */
    public long head() {
      return Math.max(admittedSeq, soldOutSeq);
    }
  }

  /**
   * Result of {@link #admitBatch}.
   *
   * @param outcome {@code ADMITTED}, {@code SKIPPED}, {@code IDLE} or {@code SOLD_OUT}
   * @param admitted passes issued
   */
  public record AdmissionResult(String outcome, int admitted) {}

  /**
   * Waiting room state of a session.
   *
   * @param enabled whether new buyers are queued right now
   * @param activeSessionAlerts firing alerts scoped to the session
   * @param activeGlobalAlerts firing platform-wide alerts
   */
  public record SessionState(
      WaitingRoomMode mode,
      boolean enabled,
      long queueLength,
      long activeSessionAlerts,
      long activeGlobalAlerts,
      Long remainingTickets) {

    static SessionState of(List<String> values) {
      return new SessionState(
          WaitingRoomMode.valueOf(values.get(0)),
          "1".equals(values.get(1)),
          Long.parseLong(values.get(2)),
          Long.parseLong(values.get(3)),
          Long.parseLong(values.get(4)),
          toLong(values.get(5)));
    }
  }
}
