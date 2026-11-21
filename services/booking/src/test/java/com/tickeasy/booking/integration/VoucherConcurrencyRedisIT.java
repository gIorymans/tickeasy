package com.tickeasy.booking.integration;

import static com.tickeasy.booking.support.ReservationFixtures.OBJECT_MAPPER;
import static com.tickeasy.booking.support.ReservationFixtures.uuid;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyCollection;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.tickeasy.booking.cache.SessionBookingCache;
import com.tickeasy.booking.model.dto.reservation.ApplyVoucherRequest;
import com.tickeasy.booking.model.dto.reservation.CheckoutResponse;
import com.tickeasy.booking.model.dto.reservation.CreateReservationRequest;
import com.tickeasy.booking.model.entity.Voucher;
import com.tickeasy.booking.repository.CatalogEventRepository;
import com.tickeasy.booking.repository.OrderItemRepository;
import com.tickeasy.booking.repository.ReservationRedisRepository;
import com.tickeasy.booking.repository.SessionInventoryRedisRepository;
import com.tickeasy.booking.repository.VoucherRepository;
import com.tickeasy.booking.repository.VoucherUsageRepository;
import com.tickeasy.booking.service.impl.CheckoutServiceImpl;
import com.tickeasy.booking.service.impl.ReservationServiceImpl;
import com.tickeasy.booking.support.RedisContainerTestBase;
import com.tickeasy.booking.support.ReservationFixtures;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.enums.VoucherStatus;
import com.tickeasy.common.exception.BusinessException;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Sprint 2, Booking, integration test: "Áp cùng voucher đồng thời khi mã còn ít lượt: không dùng
 * vượt giới hạn". CheckoutServiceImpl, ReservationServiceImpl, the Redis repositories and their Lua
 * scripts (APPLY_VOUCHER_SCRIPT, REMOVE_VOUCHER_SCRIPT) run for real against a Redis container. The
 * PostgreSQL side (voucher row with {@code used_count}, {@code voucher_usages} of the account) and
 * the Catalog read model are mocked with fixed values: they are read before the script and do not
 * change during the race. Both the total limit and the per-account limit are raced. Script:
 * docs/04-testing/scripts/s2-booking-voucher-concurrency-integration-case.md
 */
class VoucherConcurrencyRedisIT extends RedisContainerTestBase {

  private static final int REQUESTS = 1_000;
  private static final String GA_TYPE = uuid(0x302);
  private static final String EXHAUSTED = "BOOKING_VOUCHER_EXHAUSTED";
  private static final String ACCOUNT_LIMIT = "BOOKING_VOUCHER_ACCOUNT_LIMIT_REACHED";

  /** Event of each session; one session per event. */
  private final Map<String, UUID> eventOfSession = new ConcurrentHashMap<>();

  private SessionInventoryRedisRepository inventory;
  private ReservationServiceImpl reservationService;
  private CheckoutServiceImpl checkoutService;
  private VoucherRepository vouchers;
  private VoucherUsageRepository voucherUsages;

  /** A reservation held by an account. */
  private record Hold(UUID accountId, UUID reservationId) {}

  /** Outcome of one race. */
  private record Race(
      List<UUID> applied,
      Map<String, Integer> refusedByCode,
      List<Throwable> unexpected,
      int maxInFlight,
      long elapsedMillis) {}

  @BeforeEach
  void setUp() {
    eventOfSession.clear();
    inventory = new SessionInventoryRedisRepository(redis);
    ReservationRedisRepository reservations = new ReservationRedisRepository(redis);
    SessionBookingCache cache = mock(SessionBookingCache.class);
    when(cache.findSession(anyString()))
        .thenAnswer(
            call -> {
              String sessionId = call.getArgument(0);
              UUID eventId = eventOfSession.get(sessionId);
              if (eventId == null) {
                return Optional.empty();
              }
              return Optional.of(
                  ReservationFixtures.onSaleSession(
                      eventId,
                      sessionId,
                      10,
                      ReservationFixtures.ticketType(GA_TYPE, SeatType.GA, 10)));
            });
    OrderItemRepository orderItems = mock(OrderItemRepository.class);
    when(orderItems.sumTicketQuantity(any(), any(), anyCollection(), any())).thenReturn(0L);
    vouchers = mock(VoucherRepository.class);
    voucherUsages = mock(VoucherUsageRepository.class);
    reservationService =
        ReservationFixtures.service(
            cache, inventory, reservations, orderItems, ReservationFixtures.defaultProperties());
    checkoutService =
        new CheckoutServiceImpl(
            reservations,
            cache,
            mock(CatalogEventRepository.class),
            orderItems,
            vouchers,
            voucherUsages,
            OBJECT_MAPPER);
  }

  // ---- data -------------------------------------------------------------------------------

  /** A session on sale with plenty of GA stock, in a new event. */
  private String newSession(long number) {
    String sessionId = uuid(0x4000 + number);
    eventOfSession.put(sessionId, UUID.randomUUID());
    inventory.initOrAdjustGaInventory(sessionId, GA_TYPE, 100_000, 0);
    inventory.initOrAdjustTotalInventory(sessionId, 100_000, 0);
    return sessionId;
  }

  private Hold hold(UUID accountId, String sessionId) {
    UUID reservationId =
        reservationService
            .create(
                accountId,
                new CreateReservationRequest(
                    sessionId, List.of(), List.of(new CreateReservationRequest.GaItem(GA_TYPE, 1))))
            .reservationId();
    return new Hold(accountId, reservationId);
  }

  private Voucher voucher(
      String code,
      Voucher.SponsorType sponsor,
      UUID eventId,
      Integer maxUsage,
      int usedCount,
      int perAccountLimit) {
    Voucher voucher =
        Voucher.builder()
            .code(code)
            .eventId(eventId)
            .sponsorType(sponsor)
            .targetType(sponsor == Voucher.SponsorType.PLATFORM ? Voucher.TargetType.ALL : null)
            .discountType(Voucher.DiscountType.FIXED_AMOUNT)
            .discountValue(10_000)
            .maxUsage(maxUsage)
            .usedCount(usedCount)
            .perAccountLimit(perAccountLimit)
            .status(VoucherStatus.ACTIVE)
            .validFrom(Instant.now().minus(Duration.ofDays(1)))
            .validUntil(Instant.now().plus(Duration.ofDays(30)))
            .build();
    voucher.setId(UUID.randomUUID());
    when(vouchers.findByCode(code)).thenReturn(Optional.of(voucher));
    when(vouchers.findById(voucher.getId())).thenReturn(Optional.of(voucher));
    return voucher;
  }

  private long holdsOf(Voucher voucher) {
    Long count =
        redis.opsForZSet().zCard(ReservationRedisRepository.voucherHoldsKey(voucher.getId()));
    return count == null ? 0 : count;
  }

  private Set<String> holdMembers(Voucher voucher) {
    Set<String> members =
        redis
            .opsForZSet()
            .range(ReservationRedisRepository.voucherHoldsKey(voucher.getId()), 0, -1);
    return members == null ? Set.of() : members;
  }

  private long accountHoldsOf(Voucher voucher, UUID accountId) {
    Long count =
        redis
            .opsForZSet()
            .zCard(ReservationRedisRepository.voucherAccountHoldsKey(voucher.getId(), accountId));
    return count == null ? 0 : count;
  }

  /** Reservation ids whose Redis hash records the voucher. */
  private Set<String> reservationsHolding(Voucher voucher) {
    Set<String> result = new HashSet<>();
    Set<String> keys = redis.keys("reservation:*");
    for (String key : keys == null ? Set.<String>of() : keys) {
      Object voucherId = redis.opsForHash().get(key, "voucherId");
      if (voucher.getId().toString().equals(voucherId)) {
        result.add(key.substring("reservation:".length()));
      }
    }
    return result;
  }

  // ---- race -------------------------------------------------------------------------------

  /**
   * Runs every task at once, one platform thread each, behind a start gate. A task returns the
   * reservation id that got the voucher, or null when it did something else successfully.
   */
  private Race race(List<Callable<UUID>> tasks) throws Exception {
    int count = tasks.size();
    CountDownLatch ready = new CountDownLatch(count);
    CountDownLatch start = new CountDownLatch(1);
    AtomicInteger inFlight = new AtomicInteger();
    AtomicInteger maxInFlight = new AtomicInteger();
    List<UUID> applied = Collections.synchronizedList(new ArrayList<>());
    Map<String, Integer> refused = new ConcurrentHashMap<>();
    List<Throwable> unexpected = Collections.synchronizedList(new ArrayList<>());

    long elapsed;
    try (ExecutorService pool = Executors.newFixedThreadPool(count)) {
      List<Future<?>> futures = new ArrayList<>();
      for (Callable<UUID> task : tasks) {
        futures.add(
            pool.submit(
                () -> {
                  ready.countDown();
                  start.await();
                  maxInFlight.accumulateAndGet(inFlight.incrementAndGet(), Math::max);
                  try {
                    UUID reservationId = task.call();
                    if (reservationId != null) {
                      applied.add(reservationId);
                    }
                  } catch (BusinessException refusal) {
                    refused.merge(refusal.getErrorCode().getCode(), 1, Integer::sum);
                  } catch (Throwable other) {
                    unexpected.add(other);
                  } finally {
                    inFlight.decrementAndGet();
                  }
                  return null;
                }));
      }
      assertThat(ready.await(30, TimeUnit.SECONDS)).as("all requests ready").isTrue();
      long begin = System.nanoTime();
      start.countDown();
      for (Future<?> future : futures) {
        future.get(60, TimeUnit.SECONDS);
      }
      elapsed = Duration.ofNanos(System.nanoTime() - begin).toMillis();
    }
    return new Race(applied, refused, unexpected, maxInFlight.get(), elapsed);
  }

  private Callable<UUID> apply(Hold hold, String code) {
    return () -> {
      CheckoutResponse checkout =
          checkoutService.applyVoucher(
              hold.accountId(), hold.reservationId(), new ApplyVoucherRequest(code));
      assertThat(checkout.voucher().code()).isEqualTo(code);
      return hold.reservationId();
    };
  }

  private static void report(String name, int requests, Race race, String state) {
    System.out.printf(
        "[VOUCHER] %s: requests=%d applied=%d refused=%s unexpected=%d maxInFlight=%d"
            + " elapsedMs=%d %s%n",
        name,
        requests,
        race.applied().size(),
        race.refusedByCode(),
        race.unexpected().size(),
        race.maxInFlight(),
        race.elapsedMillis(),
        state);
  }

  private static Set<String> ids(List<UUID> reservationIds) {
    Set<String> result = new HashSet<>();
    reservationIds.forEach(id -> result.add(id.toString()));
    return result;
  }

  // ---- giới hạn tổng ----------------------------------------------------------------------

  /** 1,000 accounts, one reservation each in one event, apply the organizer voucher at once. */
  private void raceTotalLimit(String name, int maxUsage, int usedCount) throws Exception {
    String sessionId = newSession(1);
    Voucher voucher =
        voucher(
            name,
            Voucher.SponsorType.ORGANIZER,
            eventOfSession.get(sessionId),
            maxUsage,
            usedCount,
            1);
    when(voucherUsages.countByVoucherIdAndAccountId(any(), any())).thenReturn(0L);
    List<Callable<UUID>> tasks = new ArrayList<>();
    for (int i = 0; i < REQUESTS; i++) {
      tasks.add(apply(hold(UUID.randomUUID(), sessionId), name));
    }
    int left = maxUsage - usedCount;

    Race race = race(tasks);
    report(
        name,
        REQUESTS,
        race,
        "maxUsage=" + maxUsage + " usedCount=" + usedCount + " holds=" + holdsOf(voucher));

    assertThat(race.unexpected()).isEmpty();
    assertThat(race.applied()).hasSize(left);
    assertThat(race.refusedByCode()).containsExactly(Map.entry(EXHAUSTED, REQUESTS - left));
    assertThat(usedCount + holdsOf(voucher)).as("uses never above maxUsage").isEqualTo(maxUsage);
    assertThat(holdMembers(voucher)).isEqualTo(ids(race.applied()));
    assertThat(reservationsHolding(voucher)).isEqualTo(ids(race.applied()));
  }

  @Test
  @DisplayName("V1: còn 1 lượt (max 1, đã dùng 0), 1.000 phiên áp cùng lúc: đúng 1 giữ được lượt")
  void lastUseIsTakenOnce() throws Exception {
    raceTotalLimit("CKLAST1", 1, 0);
  }

  @Test
  @DisplayName("V2: còn 3 lượt (max 5, đã dùng 2), 1.000 phiên áp cùng lúc: đúng 3 giữ được lượt")
  void fewUsesLeftAreNeverOverused() throws Exception {
    raceTotalLimit("CKLAST3", 5, 2);
  }

  // ---- giới hạn mỗi tài khoản -------------------------------------------------------------

  @Test
  @DisplayName(
      "V3: một tài khoản còn 1 lượt (giới hạn 2, đã dùng 1), áp cùng lúc trên 50 phiên ở 50 sự kiện:"
          + " đúng 1 thành công")
  void perAccountLimitUnderConcurrency() throws Exception {
    int events = 50;
    Voucher voucher = voucher("CKACCOUNT", Voucher.SponsorType.PLATFORM, null, null, 0, 2);
    UUID account = UUID.randomUUID();
    when(voucherUsages.countByVoucherIdAndAccountId(voucher.getId(), account)).thenReturn(1L);
    List<Callable<UUID>> tasks = new ArrayList<>();
    for (int i = 0; i < events; i++) {
      tasks.add(apply(hold(account, newSession(100 + i)), "CKACCOUNT"));
    }

    Race race = race(tasks);
    report(
        "CKACCOUNT",
        events,
        race,
        "perAccountLimit=2 accountUsed=1 accountHolds=" + accountHoldsOf(voucher, account));

    assertThat(race.unexpected()).isEmpty();
    assertThat(race.applied()).hasSize(1);
    assertThat(race.refusedByCode()).containsExactly(Map.entry(ACCOUNT_LIMIT, events - 1));
    assertThat(1 + accountHoldsOf(voucher, account)).as("account uses never above 2").isEqualTo(2);
    assertThat(holdsOf(voucher)).isEqualTo(1);
    assertThat(reservationsHolding(voucher)).isEqualTo(ids(race.applied()));
  }

  @Test
  @DisplayName(
      "V4: cả hai giới hạn: max 10, mỗi tài khoản 1; 20 tài khoản × 10 sự kiện = 200 phiên áp cùng"
          + " lúc: đúng 10 lượt, mỗi tài khoản tối đa 1")
  void totalAndPerAccountLimitsTogether() throws Exception {
    int accounts = 20;
    int events = 10;
    int maxUsage = 10;
    Voucher voucher = voucher("CKBOTH", Voucher.SponsorType.PLATFORM, null, maxUsage, 0, 1);
    when(voucherUsages.countByVoucherIdAndAccountId(any(), any())).thenReturn(0L);
    List<String> sessions = new ArrayList<>();
    for (int e = 0; e < events; e++) {
      sessions.add(newSession(200 + e));
    }
    List<UUID> accountIds = new ArrayList<>();
    Map<UUID, UUID> accountOfReservation = new HashMap<>();
    List<Callable<UUID>> tasks = new ArrayList<>();
    for (int a = 0; a < accounts; a++) {
      UUID account = UUID.randomUUID();
      accountIds.add(account);
      for (String sessionId : sessions) {
        Hold hold = hold(account, sessionId);
        accountOfReservation.put(hold.reservationId(), account);
        tasks.add(apply(hold, "CKBOTH"));
      }
    }

    Race race = race(tasks);
    Map<UUID, Integer> appliedPerAccount = new HashMap<>();
    for (UUID reservationId : race.applied()) {
      appliedPerAccount.merge(accountOfReservation.get(reservationId), 1, Integer::sum);
    }
    long accountHoldsTotal = 0;
    long maxAccountHolds = 0;
    for (UUID account : accountIds) {
      long held = accountHoldsOf(voucher, account);
      accountHoldsTotal += held;
      maxAccountHolds = Math.max(maxAccountHolds, held);
    }
    report(
        "CKBOTH",
        tasks.size(),
        race,
        "holds="
            + holdsOf(voucher)
            + " accountsWithUse="
            + appliedPerAccount.size()
            + " maxAccountHolds="
            + maxAccountHolds);

    assertThat(race.unexpected()).isEmpty();
    assertThat(race.applied()).hasSize(maxUsage);
    assertThat(appliedPerAccount)
        .hasSize(maxUsage)
        .allSatisfy((account, n) -> assertThat(n).isEqualTo(1));
    assertThat(race.refusedByCode().keySet()).isSubsetOf(EXHAUSTED, ACCOUNT_LIMIT);
    assertThat(race.refusedByCode().values().stream().mapToInt(Integer::intValue).sum())
        .isEqualTo(tasks.size() - maxUsage);
    assertThat(holdsOf(voucher)).isEqualTo(maxUsage);
    assertThat(maxAccountHolds).isLessThanOrEqualTo(1);
    assertThat(accountHoldsTotal).isEqualTo(maxUsage);
    assertThat(reservationsHolding(voucher)).isEqualTo(ids(race.applied()));
  }

  // ---- gỡ mã trong lúc tranh lượt ---------------------------------------------------------

  @Test
  @DisplayName(
      "V5: max 2 đang được 2 phiên giữ; 2 phiên gỡ mã cùng lúc với 1.000 phiên khác áp: lượt giữ"
          + " cuối ≤ 2 và khớp bản ghi giữ chỗ")
  void removeAndApplyConcurrently() throws Exception {
    String sessionId = newSession(300);
    Voucher voucher =
        voucher("CKSWAP", Voucher.SponsorType.ORGANIZER, eventOfSession.get(sessionId), 2, 0, 1);
    when(voucherUsages.countByVoucherIdAndAccountId(any(), any())).thenReturn(0L);
    List<Hold> holders =
        List.of(hold(UUID.randomUUID(), sessionId), hold(UUID.randomUUID(), sessionId));
    for (Hold holder : holders) {
      checkoutService.applyVoucher(
          holder.accountId(), holder.reservationId(), new ApplyVoucherRequest("CKSWAP"));
    }
    assertThat(holdsOf(voucher)).isEqualTo(2);

    List<Callable<UUID>> tasks = new ArrayList<>();
    AtomicInteger removed = new AtomicInteger();
    for (Hold holder : holders) {
      tasks.add(
          () -> {
            CheckoutResponse checkout =
                checkoutService.removeVoucher(holder.accountId(), holder.reservationId());
            assertThat(checkout.voucher()).isNull();
            removed.incrementAndGet();
            return null;
          });
    }
    for (int i = 0; i < REQUESTS; i++) {
      tasks.add(apply(hold(UUID.randomUUID(), sessionId), "CKSWAP"));
    }
    Collections.shuffle(tasks, new java.util.Random(20261116L));

    Race race = race(tasks);
    report("CKSWAP", tasks.size(), race, "removed=" + removed.get() + " holds=" + holdsOf(voucher));

    assertThat(race.unexpected()).isEmpty();
    assertThat(removed.get()).isEqualTo(2);
    assertThat(race.applied()).hasSizeLessThanOrEqualTo(2);
    assertThat(race.refusedByCode().keySet()).isSubsetOf(EXHAUSTED);
    assertThat(race.applied().size() + race.refusedByCode().getOrDefault(EXHAUSTED, 0))
        .isEqualTo(REQUESTS);
    assertThat(holdsOf(voucher)).isLessThanOrEqualTo(2).isEqualTo(race.applied().size());
    assertThat(holdMembers(voucher)).isEqualTo(ids(race.applied()));
    assertThat(reservationsHolding(voucher)).isEqualTo(ids(race.applied()));
  }
}
