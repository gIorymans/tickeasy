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
 * soldOutSeq, closedReason, lastAdmitAt, shuffleNext), {@code waiting_room:queue:{sessionId}}
 * (sorted set of entry ids scored by a per-session sequence for strict FIFO), {@code
 * waiting_room:prequeue:{sessionId}} (entries that joined before the sale start, all scored 0 so
 * Redis orders them by their random entry id), {@code waiting_room:alerts:{sessionId}} (firing
 * SigNoz alerts scored by last firing time, backdated once resolved). Global alerts live in {@code
 * waiting_room:global_alerts}, and buyers admitted across all sessions in the current admission
 * window in {@code waiting_room:global_admissions} (hash: window, count). Entries and passes live
 * in {@code waiting_room:entry:{entryId}} and {@code waiting_room:pass:{passId}}; {@code
 * waiting_room:presence:{entryId}} expires when the buyer leaves the waiting room. Booking
 * maintains {@code inventory_total:{sessionId}} (tickets left) and {@code
 * event_waiting_room:{sessionId}} (hash: eventId, saleStartAt, cancelled; present while the
 * session's event has its waiting room turned on); Catalog keeps {@code
 * event:{eventId}:sales_paused} while the event's sales are paused.
 */
@Repository
public class WaitingRoomRedisRepository {

  private static final String ACTIVE_SESSIONS_KEY = "waiting_room:active_sessions";

  private static final String LIBRARY =
      """
      local ACTIVE_SESSIONS = 'waiting_room:active_sessions'
      local GLOBAL_ALERTS = 'waiting_room:global_alerts'
      local GLOBAL_ADMISSIONS = 'waiting_room:global_admissions'
      -- Entries moved from the draw into the queue per script, so a large draw never blocks
      -- Redis for long; ZREM also takes them as arguments, which Lua caps at a few thousand.
      local SHUFFLE_CHUNK = 1000
      local function str(n) return string.format('%.0f', n) end
      local function now_ms()
        local t = redis.call('TIME')
        return tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)
      end
      local function state_key(sid) return 'waiting_room:state:' .. sid end
      local function queue_key(sid) return 'waiting_room:queue:' .. sid end
      local function prequeue_key(sid) return 'waiting_room:prequeue:' .. sid end
      local function alerts_key(sid) return 'waiting_room:alerts:' .. sid end
      local function entry_key(id) return 'waiting_room:entry:' .. id end
      local function pass_key(id) return 'waiting_room:pass:' .. id end
      local function presence_key(id) return 'waiting_room:presence:' .. id end
      local function user_entry_key(sid, acc) return 'waiting_room:user_entry:' .. sid .. ':' .. acc end
      local function inventory_key(sid) return 'inventory_total:' .. sid end
      local function event_room_key(sid) return 'event_waiting_room:' .. sid end
      local function remaining_of(sid) return redis.call('GET', inventory_key(sid)) or '' end

      -- Sale data Booking publishes for sessions of events with their own waiting room, or nil.
      local function event_room(sid)
        local r = redis.call('HMGET', event_room_key(sid), 'saleStartAt', 'eventId', 'cancelled')
        if not r[1] then return nil end
        return {sale_start = tonumber(r[1]), event_id = r[2] or nil, cancelled = r[3] == '1'}
      end

      local function sales_paused(room)
        return room ~= nil and room.event_id ~= nil
          and redis.call('EXISTS', 'event:' .. room.event_id .. ':sales_paused') == 1
      end

      -- Entries of events with their own waiting room lose their place once the buyer has been
      -- gone longer than the presence timeout (booking-reservation-business.md 4.5).
      local function absent(entry_id, presence)
        return presence == '1' and redis.call('EXISTS', presence_key(entry_id)) == 0
      end

      local function closed_status(sid)
        return redis.call('HGET', state_key(sid), 'closedReason') or 'SOLD_OUT'
      end

      local function session_state(sid, now, alert_expiry_ms)
        local since = str(now - alert_expiry_ms)
        local mode = redis.call('HGET', state_key(sid), 'mode') or 'AUTO'
        local queued = redis.call('ZCARD', queue_key(sid)) + redis.call('ZCARD', prequeue_key(sid))
        local session_alerts = redis.call('ZCOUNT', alerts_key(sid), since, '+inf')
        local global_alerts = redis.call('ZCOUNT', GLOBAL_ALERTS, since, '+inf')
        local event_room_on = redis.call('EXISTS', event_room_key(sid)) == 1
        -- An event with its waiting room on is throttled from the first buyer: alerts fire about
        -- 1.5 minutes into a sale-opening surge, after the damage. In AUTO mode a non-empty queue
        -- keeps the room on after alerts resolve (drain mode), so queued buyers are not overtaken
        -- by newcomers.
        local enabled = mode == 'ON'
          or (mode == 'AUTO' and (event_room_on or (session_alerts + global_alerts + queued) > 0))
        return {mode, enabled and '1' or '0', str(queued), str(session_alerts),
          str(global_alerts), remaining_of(sid), event_room_on and '1' or '0'}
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

      -- Buyers let in by batches during an admission window. Join adds them to its direct count,
      -- so buyers arriving right after a batch emptied the queue cannot get a second batch in.
      local function batch_window(sid, window)
        local b = redis.call('HMGET', state_key(sid), 'batchWindow', 'batchCount')
        if tonumber(b[1] or '-1') ~= window then return 0 end
        return tonumber(b[2] or '0')
      end

      -- Buyers admitted across all sessions in an admission window, by batch or straight from
      -- join. Booking capacity is shared, so the per-session batch alone does not bound the load
      -- when many sessions queue at once.
      local function global_used(window)
        local g = redis.call('HMGET', GLOBAL_ADMISSIONS, 'window', 'count')
        if tonumber(g[1] or '-1') ~= window then return 0 end
        return tonumber(g[2] or '0')
      end

      local function count_global(window, count)
        redis.call('HSET', GLOBAL_ADMISSIONS, 'window', str(window), 'count', str(count))
      end

      -- Takes the sequence numbers of everyone in the draw before anyone who joins after the
      -- sale start gets one, so the draw can move into the queue over several scripts and still
      -- stay ahead of later buyers.
      local function reserve_shuffle(sid)
        local sk = state_key(sid)
        if redis.call('HEXISTS', sk, 'shuffleNext') == 1 then return end
        local drawn = redis.call('ZCARD', prequeue_key(sid))
        if drawn == 0 then return end
        local last = redis.call('HINCRBY', sk, 'seq', drawn)
        redis.call('HSET', sk, 'shuffleNext', str(last - drawn))
      end

      -- Moves the next chunk of the draw into the queue in draw order. A buyer who left the
      -- waiting room loses the place and leaves its sequence number unused.
      local function shuffle_step(sid, entry_ttl)
        reserve_shuffle(sid)
        local sk, pk, qk = state_key(sid), prequeue_key(sid), queue_key(sid)
        local ids = redis.call('ZRANGE', pk, 0, SHUFFLE_CHUNK - 1)
        local seq = tonumber(redis.call('HGET', sk, 'shuffleNext'))
        for _, id in ipairs(ids) do
          seq = seq + 1
          local ek = entry_key(id)
          local e = redis.call('HMGET', ek, 'accountId', 'presence')
          if e[1] and not absent(id, e[2]) then
            redis.call('ZADD', qk, seq, id)
            redis.call('HSET', ek, 'status', 'WAITING', 'seq', str(seq))
            redis.call('EXPIRE', ek, entry_ttl)
            redis.call('EXPIRE', user_entry_key(sid, e[1]), entry_ttl)
          elseif e[1] then
            redis.call('HSET', ek, 'status', 'EXPIRED')
          end
        end
        if #ids > 0 then redis.call('ZREM', pk, unpack(ids)) end
        if redis.call('ZCARD', pk) == 0 then
          redis.call('HDEL', sk, 'shuffleNext')
        else
          redis.call('HSET', sk, 'shuffleNext', str(seq))
        end
      end

      -- {status, entryId, sessionId, accountId, position, seq, passId, passExpiresAt, remaining,
      --  saleStartAt, salesPaused}
      local function entry_view(entry_id)
        local e = redis.call('HMGET', entry_key(entry_id),
          'status', 'sessionId', 'accountId', 'seq', 'passId', 'passExpiresAt', 'presence')
        if not e[1] then return {'NOT_FOUND', entry_id, '', '', '', '', '', '', '', '', '0'} end
        local status = e[1]
        local position = ''
        -- The draw and admission rewrite the status in the same script that moves the entry, so
        -- a waiting entry missing from its set can only have been dropped when the queue closed.
        if status == 'PRE_QUEUE' then
          if not redis.call('ZSCORE', prequeue_key(e[2]), entry_id) then
            status = closed_status(e[2])
          end
        elseif status == 'WAITING' then
          local rank = redis.call('ZRANK', queue_key(e[2]), entry_id)
          if rank then
            -- While the draw is still moving into the queue, a buyer who joined after the sale
            -- start is also behind every drawn buyer not moved yet.
            local undrawn = redis.call('ZCARD', prequeue_key(e[2]))
            local drawn_up_to = tonumber(redis.call('HGET', state_key(e[2]), 'shuffleNext') or '0')
            if undrawn > 0 and tonumber(e[4]) > drawn_up_to + undrawn then rank = rank + undrawn end
            position = str(rank + 1)
          else
            status = closed_status(e[2])
          end
        elseif status == 'ADMITTED' and (not e[5] or redis.call('EXISTS', pass_key(e[5])) == 0) then
          status = 'EXPIRED'
        end
        if (status == 'PRE_QUEUE' or status == 'WAITING') and absent(entry_id, e[7]) then
          status = 'EXPIRED'
          position = ''
        end
        local room = event_room(e[2])
        return {status, entry_id, e[2], e[3], position, e[4] or '', e[5] or '', e[6] or '',
          remaining_of(e[2]), room and str(room.sale_start) or '', sales_paused(room) and '1' or '0'}
      end
      """;

  private static final RedisScript<List<String>> JOIN_SCRIPT =
      script(
          """
          local sid, acc, new_entry, new_pass = ARGV[1], ARGV[2], ARGV[3], ARGV[4]
          local pass_ttl, entry_ttl = tonumber(ARGV[5]), tonumber(ARGV[6])
          local admitted_ttl, alert_expiry = tonumber(ARGV[7]), tonumber(ARGV[8])
          local batch, interval = tonumber(ARGV[9]), tonumber(ARGV[10])
          local global_batch, pre_queue_window = tonumber(ARGV[11]), tonumber(ARGV[12])
          local presence_ttl = tonumber(ARGV[13])
          local sk, pk, ue = state_key(sid), prequeue_key(sid), user_entry_key(sid, acc)

          local function admit_now(now)
            local pass = pass_key(new_pass)
            redis.call('HSET', pass, 'accountId', acc, 'sessionId', sid)
            redis.call('EXPIRE', pass, pass_ttl)
            redis.call('HSET', entry_key(new_entry), 'status', 'ADMITTED', 'sessionId', sid,
              'accountId', acc, 'passId', new_pass, 'passExpiresAt', str(now + pass_ttl * 1000),
              'createdAt', str(now))
            redis.call('EXPIRE', entry_key(new_entry), admitted_ttl)
            redis.call('SET', ue, new_entry, 'EX', admitted_ttl)
          end

          local function created()
            local view = entry_view(new_entry)
            table.insert(view, 1, 'CREATED')
            return view
          end

          -- One live entry per buyer and session: reloads and extra tabs get the same entry
          -- instead of a second place in the queue. Coming back also counts as being present.
          local existing = redis.call('GET', ue)
          if existing then
            local view = entry_view(existing)
            if view[1] == 'WAITING' or view[1] == 'PRE_QUEUE' or view[1] == 'ADMITTED' then
              if view[1] ~= 'ADMITTED' then
                redis.call('SET', presence_key(existing), '1', 'EX', presence_ttl)
              end
              table.insert(view, 1, 'EXISTING')
              return view
            end
          end

          local now = now_ms()
          local room = event_room(sid)
          local function no_entry(outcome)
            return {outcome, outcome, '', sid, acc, '', '', '', '', remaining_of(sid),
              room and str(room.sale_start) or '', sales_paused(room) and '1' or '0'}
          end
          if room and room.cancelled then return no_entry('CANCELLED') end
          local presence = room and '1' or '0'

          -- Before the sale start buyers join the draw rather than the queue. Once the draw has
          -- begun moving into the queue, a later sale start no longer reopens it.
          if room and now < room.sale_start and redis.call('HEXISTS', sk, 'shuffleNext') == 0 then
            if now < room.sale_start - pre_queue_window or redis.call('HGET', sk, 'mode') == 'OFF' then
              return no_entry('NOT_OPEN')
            end
            -- The same score for everyone makes Redis order the draw by entry id, a random UUID.
            redis.call('ZADD', pk, 0, new_entry)
            redis.call('HSET', entry_key(new_entry), 'status', 'PRE_QUEUE', 'sessionId', sid,
              'accountId', acc, 'presence', '1', 'createdAt', str(now))
            redis.call('EXPIRE', entry_key(new_entry), entry_ttl)
            redis.call('SET', ue, new_entry, 'EX', entry_ttl)
            redis.call('SET', presence_key(new_entry), '1', 'EX', presence_ttl)
            redis.call('SADD', ACTIVE_SESSIONS, sid)
            return created()
          end
          if room and redis.call('ZCARD', pk) > 0 then reserve_shuffle(sid) end

          local state = session_state(sid, now, alert_expiry)
          if state[2] == '0' then
            admit_now(now)
            return created()
          end
          local remaining = tonumber(state[6])
          if remaining and remaining <= 0 then return no_entry('SOLD_OUT') end
          -- Nobody is waiting and this window's batch still has room: queueing would only make
          -- the buyer wait for the next tick, so the pass is issued now and counted in the batch.
          -- Buyers a batch already let in during this window use up the same room.
          local window, used = direct_window(sid, now, interval)
          local platform_used = global_used(window)
          if state[3] == '0' and used + batch_window(sid, window) < batch
              and platform_used < global_batch
              and not sales_paused(room) then
            redis.call('HSET', sk, 'directWindow', str(window), 'directCount', str(used + 1))
            count_global(window, platform_used + 1)
            admit_now(now)
            return created()
          end
          local seq = redis.call('HINCRBY', sk, 'seq', 1)
          redis.call('ZADD', queue_key(sid), seq, new_entry)
          redis.call('HSET', entry_key(new_entry), 'status', 'WAITING', 'sessionId', sid,
            'accountId', acc, 'seq', str(seq), 'presence', presence, 'createdAt', str(now))
          redis.call('EXPIRE', entry_key(new_entry), entry_ttl)
          redis.call('SET', ue, new_entry, 'EX', entry_ttl)
          if presence == '1' then
            redis.call('SET', presence_key(new_entry), '1', 'EX', presence_ttl)
          end
          redis.call('SADD', ACTIVE_SESSIONS, sid)
          return created()
          """);

  private static final RedisScript<List<String>> ENTRY_SCRIPT =
      script("return entry_view(ARGV[1])");

  private static final RedisScript<List<String>> ADMIT_SCRIPT =
      script(
          """
          local sid, batch, interval = ARGV[1], tonumber(ARGV[2]), tonumber(ARGV[3])
          local pass_ttl, admitted_ttl = tonumber(ARGV[4]), tonumber(ARGV[5])
          local global_batch, entry_ttl = tonumber(ARGV[6]), tonumber(ARGV[7])
          local sk, qk, pk = state_key(sid), queue_key(sid), prequeue_key(sid)
          local now = now_ms()
          local room = event_room(sid)

          if room and room.cancelled then
            redis.call('HSET', sk, 'soldOutSeq', redis.call('HGET', sk, 'seq') or '0',
              'closedReason', 'CANCELLED')
            redis.call('HDEL', sk, 'shuffleNext')
            redis.call('DEL', qk, pk)
            redis.call('SREM', ACTIVE_SESSIONS, sid)
            return {'CANCELLED', '0'}
          end
          if room and now < room.sale_start then return {'NOT_STARTED', '0'} end
          -- Nobody is admitted until the whole draw is in the queue, or a later buyer already
          -- queued could be let in ahead of a drawn one not yet moved.
          if redis.call('ZCARD', pk) > 0 then
            shuffle_step(sid, entry_ttl)
            return {'SHUFFLING', '0'}
          end
          -- Admitted buyers could not hold tickets while sales are paused and would lose their
          -- turn when the pass expires, so the queue waits (booking-reservation-business.md 4.8).
          if sales_paused(room) then return {'PAUSED', '0'} end

          -- Every instance runs this script; the timestamp lets only one batch through per
          -- interval regardless of how many instances call it.
          local last = tonumber(redis.call('HGET', sk, 'lastAdmitAt') or '0')
          if now - last < interval then return {'SKIPPED', '0'} end
          -- The next batch is due one interval after the previous due time, not after this tick,
          -- so a tick that lands just short of the interval does not push every later batch back.
          -- After a pause longer than one interval the cadence restarts from now.
          local due = last + interval
          local admit_at = str(now - due < interval and due or now)

          if redis.call('ZCARD', qk) == 0 then
            redis.call('HSET', sk, 'lastAdmitAt', admit_at)
            redis.call('SREM', ACTIVE_SESSIONS, sid)
            return {'IDLE', '0'}
          end

          local remaining = tonumber(remaining_of(sid))
          if remaining and remaining <= 0 then
            redis.call('HSET', sk, 'lastAdmitAt', admit_at,
              'soldOutSeq', redis.call('HGET', sk, 'seq') or '0')
            redis.call('DEL', qk)
            redis.call('SREM', ACTIVE_SESSIONS, sid)
            return {'SOLD_OUT', '0'}
          end

          local window, direct = direct_window(sid, now, interval)
          if direct >= batch then
            redis.call('HSET', sk, 'lastAdmitAt', admit_at)
            return {'ADMITTED', '0'}
          end
          local platform_used = global_used(window)
          -- Other sessions spent the platform budget of this window. The session keeps its turn
          -- and retries on the next tick, so one whose cadence falls late in the window is not
          -- left out of every window.
          if platform_used >= global_batch then return {'THROTTLED', '0'} end
          redis.call('HSET', sk, 'lastAdmitAt', admit_at)
          local quota = math.min(batch - direct, global_batch - platform_used)
          local admitted, scanned = 0, 0
          local last_seq = nil
          -- Entries of buyers who left are skipped and the next buyer takes the place, up to a
          -- bound that keeps one script short.
          while admitted < quota and scanned < quota * 10 do
            local popped = redis.call('ZPOPMIN', qk)
            if #popped == 0 then break end
            scanned = scanned + 1
            local entry_id = popped[1]
            last_seq = popped[2]
            local ek = entry_key(entry_id)
            local e = redis.call('HMGET', ek, 'accountId', 'presence')
            if e[1] and absent(entry_id, e[2]) then
              redis.call('HSET', ek, 'status', 'EXPIRED')
            elseif e[1] then
              admitted = admitted + 1
              local pass_id = ARGV[7 + admitted]
              local pass = pass_key(pass_id)
              redis.call('HSET', pass, 'accountId', e[1], 'sessionId', sid)
              redis.call('EXPIRE', pass, pass_ttl)
              redis.call('HSET', ek, 'status', 'ADMITTED', 'passId', pass_id,
                'passExpiresAt', str(now + pass_ttl * 1000))
              redis.call('EXPIRE', ek, admitted_ttl)
              redis.call('EXPIRE', user_entry_key(sid, e[1]), admitted_ttl)
            end
          end
          if last_seq then redis.call('HSET', sk, 'admittedSeq', last_seq) end
          if admitted > 0 then
            count_global(window, platform_used + admitted)
            redis.call('HSET', sk, 'batchWindow', str(window),
              'batchCount', str(batch_window(sid, window) + admitted))
          end
          if redis.call('ZCARD', qk) == 0 then redis.call('SREM', ACTIVE_SESSIONS, sid) end
          return {'ADMITTED', str(admitted)}
          """);

  private static final RedisScript<List<String>> SNAPSHOT_SCRIPT =
      script(
          """
          local sid = ARGV[1]
          local s = redis.call('HMGET', state_key(sid), 'admittedSeq', 'soldOutSeq')
          local room = event_room(sid)
          return {s[1] or '0', s[2] or '0', remaining_of(sid), room and str(room.sale_start) or '',
            sales_paused(room) and '1' or '0', str(now_ms())}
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
          if redis.call('ZCARD', queue_key(sid)) + redis.call('ZCARD', prequeue_key(sid)) > 0 then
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
   * <p>For a session of an event with its own waiting room, a buyer who joins within the pre-queue
   * window before the sale start enters the draw ({@code PRE_QUEUE}); earlier than that, or while
   * an admin has turned the room off, no entry is created ({@code NOT_OPEN}). Otherwise, when the
   * room is off the entry is admitted at once with a fresh pass. When it is on, a buyer who finds
   * nobody waiting is also admitted at once while the current admission window still has room in
   * both the session batch and the platform budget (counted against both) and sales are not paused;
   * otherwise the buyer is queued. When it is on and inventory is known to be zero, or the session
   * is cancelled, no entry is created.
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
            String.valueOf(properties.getAdmissionInterval().toMillis()),
            String.valueOf(properties.getGlobalAdmissionBatchSize()),
            String.valueOf(properties.getPreQueueWindow().toMillis()),
            seconds(properties.getPresenceTimeout()));
    return run(JOIN_SCRIPT, args)
        .map(values -> new JoinResult(values.get(0), EntryView.of(values.subList(1, 12))));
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
   * Records that the buyer of an entry is still in the waiting room, for the presence timeout.
   *
   * @param entryId entry id
   * @return completion signal
   */
  public Mono<Void> touchPresence(String entryId) {
    return redisTemplate
        .opsForValue()
        .set("waiting_room:presence:" + entryId, "1", properties.getPresenceTimeout())
        .then();
  }

  /**
   * Reads the session counters every waiting entry needs to work out its own position.
   *
   * @param sessionId event session id
   * @return admission and sold-out sequence marks, remaining inventory, sale start, pause state and
   *     the Redis clock
   */
  public Mono<SessionSnapshot> findSessionSnapshot(String sessionId) {
    return run(SNAPSHOT_SCRIPT, List.of(sessionId))
        .map(
            values ->
                new SessionSnapshot(
                    Long.parseLong(values.get(0)),
                    Long.parseLong(values.get(1)),
                    toLong(values.get(2)),
                    toLong(values.get(3)),
                    "1".equals(values.get(4)),
                    Long.parseLong(values.get(5))));
  }

  /**
   * Lists sessions that may have buyers queued or waiting for the draw.
   *
   * @return session ids
   */
  public Flux<String> findActiveSessions() {
    return redisTemplate.opsForSet().members(ACTIVE_SESSIONS_KEY);
  }

  /**
   * Advances the session's waiting room by one step. Closes the queue of a cancelled session; moves
   * the next chunk of the draw into the queue once the sale has started; otherwise admits the next
   * batch unless another instance did within the admission interval, taking no more than the
   * platform budget has left, or closes the queue when inventory is known to be zero.
   *
   * @param sessionId event session id
   * @return outcome ({@code ADMITTED}, {@code SKIPPED}, {@code THROTTLED} when the platform budget
   *     is spent, {@code IDLE}, {@code SOLD_OUT}, {@code CANCELLED}, {@code NOT_STARTED}, {@code
   *     SHUFFLING} while the draw is still moving, {@code PAUSED}) and the number of passes issued
   */
  public Mono<AdmissionResult> admitBatch(String sessionId) {
    int batchSize = properties.getAdmissionBatchSize();
    List<String> args = new ArrayList<>(7 + batchSize);
    args.add(sessionId);
    args.add(String.valueOf(batchSize));
    args.add(String.valueOf(properties.getAdmissionInterval().toMillis()));
    args.add(seconds(properties.getPassTtl()));
    args.add(seconds(properties.getAdmittedEntryTtl()));
    args.add(String.valueOf(properties.getGlobalAdmissionBatchSize()));
    args.add(seconds(properties.getEntryTtl()));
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
   * @param outcome {@code CREATED}, {@code EXISTING}, {@code SOLD_OUT}, {@code CANCELLED} or {@code
   *     NOT_OPEN}
   * @param entry entry view; its id is {@code null} when no entry was created
   */
  public record JoinResult(String outcome, EntryView entry) {

    public boolean created() {
      return "CREATED".equals(outcome);
    }

    public boolean notOpen() {
      return "NOT_OPEN".equals(outcome);
    }
  }

  /**
   * Entry as stored in Redis, with live position and pass validity.
   *
   * @param status {@code PRE_QUEUE}, {@code WAITING}, {@code ADMITTED}, {@code SOLD_OUT}, {@code
   *     CANCELLED} or {@code EXPIRED}
   * @param position 1-based position in the queue while waiting, otherwise {@code null}
   * @param seq queue sequence number, {@code null} before the draw and for entries admitted without
   *     queueing
   * @param passExpiresAtMillis pass expiry as epoch milliseconds
   * @param remainingTickets inventory left, {@code null} when Booking has not published it
   * @param saleStartAtMillis sale start as epoch milliseconds, {@code null} for sessions of events
   *     without their own waiting room
   * @param salesPaused whether the event's sales are paused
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
      Long remainingTickets,
      Long saleStartAtMillis,
      boolean salesPaused) {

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
          toLong(values.get(8)),
          toLong(values.get(9)),
          "1".equals(values.get(10)));
    }

    /** The same entry with the position and the session data of a later snapshot. */
    public EntryView withSnapshot(Long position, SessionSnapshot snapshot) {
      return new EntryView(
          status,
          entryId,
          sessionId,
          accountId,
          position,
          seq,
          passId,
          passExpiresAtMillis,
          snapshot.remainingTickets(),
          snapshot.saleStartAtMillis(),
          snapshot.salesPaused());
    }
  }

  /**
   * Session counters shared by all SSE clients of a session.
   *
   * @param admittedSeq sequence of the last entry popped by an admission batch
   * @param soldOutSeq last sequence issued when the queue was closed for lack of inventory or a
   *     cancellation
   * @param remainingTickets inventory left, {@code null} when unknown
   * @param saleStartAtMillis sale start as epoch milliseconds, {@code null} for sessions of events
   *     without their own waiting room
   * @param salesPaused whether the event's sales are paused
   * @param nowMillis Redis clock when the snapshot was taken
   */
  public record SessionSnapshot(
      long admittedSeq,
      long soldOutSeq,
      Long remainingTickets,
      Long saleStartAtMillis,
      boolean salesPaused,
      long nowMillis) {

    /** Highest sequence no longer in the queue; entries above it are still waiting. */
    public long head() {
      return Math.max(admittedSeq, soldOutSeq);
    }

    /** Whether the sale has not started, so the draw has not been made. */
    public boolean beforeSaleStart() {
      return saleStartAtMillis != null && nowMillis < saleStartAtMillis;
    }
  }

  /**
   * Result of {@link #admitBatch}.
   *
   * @param outcome {@code ADMITTED}, {@code SKIPPED}, {@code THROTTLED}, {@code IDLE}, {@code
   *     SOLD_OUT}, {@code CANCELLED}, {@code NOT_STARTED}, {@code SHUFFLING} or {@code PAUSED}
   * @param admitted passes issued
   */
  public record AdmissionResult(String outcome, int admitted) {}

  /**
   * Waiting room state of a session.
   *
   * @param enabled whether new buyers are queued right now
   * @param queueLength entries in the queue and in the draw
   * @param activeSessionAlerts firing alerts scoped to the session
   * @param activeGlobalAlerts firing platform-wide alerts
   * @param eventWaitingRoomEnabled whether the session's event has its waiting room turned on
   */
  public record SessionState(
      WaitingRoomMode mode,
      boolean enabled,
      long queueLength,
      long activeSessionAlerts,
      long activeGlobalAlerts,
      Long remainingTickets,
      boolean eventWaitingRoomEnabled) {

    static SessionState of(List<String> values) {
      return new SessionState(
          WaitingRoomMode.valueOf(values.get(0)),
          "1".equals(values.get(1)),
          Long.parseLong(values.get(2)),
          Long.parseLong(values.get(3)),
          Long.parseLong(values.get(4)),
          toLong(values.get(5)),
          "1".equals(values.get(6)));
    }
  }
}
