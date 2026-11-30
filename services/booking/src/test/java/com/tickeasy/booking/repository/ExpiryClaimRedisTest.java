package com.tickeasy.booking.repository;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.booking.support.RedisContainerTestBase;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

/**
 * Claims of the expiry worker on a real Redis: Booking instances running the worker at once must
 * take different reservations and orders, and work left by a stopped instance must come back.
 */
class ExpiryClaimRedisTest extends RedisContainerTestBase {

  private static final Duration LEASE = Duration.ofMinutes(1);

  private ReservationRedisRepository reservations;

  @BeforeEach
  void setUp() {
    reservations = new ReservationRedisRepository(redis);
  }

  private List<UUID> index(int count, Instant expiredAt) {
    List<UUID> ids = new ArrayList<>();
    for (int i = 0; i < count; i++) {
      UUID id = UUID.randomUUID();
      redis
          .opsForZSet()
          .add(
              ReservationRedisRepository.EXPIRY_INDEX_KEY,
              id.toString(),
              expiredAt.toEpochMilli() + i);
      ids.add(id);
    }
    return ids;
  }

  @Test
  @DisplayName("Two claims in a row take different expired reservations, never future ones")
  void claimsDoNotOverlap() {
    Instant now = Instant.now();
    List<UUID> expired = index(5, now.minusSeconds(60));
    List<UUID> future = index(2, now.plusSeconds(600));

    List<UUID> first = reservations.claimExpiredIds(now, 3, LEASE);
    List<UUID> second = reservations.claimExpiredIds(now, 3, LEASE);
    List<UUID> third = reservations.claimExpiredIds(now, 3, LEASE);

    assertThat(first).hasSize(3);
    assertThat(second).hasSize(2).doesNotContainAnyElementsOf(first);
    assertThat(third).isEmpty();
    Set<UUID> claimed = new HashSet<>(first);
    claimed.addAll(second);
    assertThat(claimed).containsExactlyInAnyOrderElementsOf(expired);
    assertThat(claimed).doesNotContainAnyElementsOf(future);
  }

  @Test
  @DisplayName("A claimed reservation left in the index is due again once the lease ends")
  void leaseEndsAndMemberComesBack() {
    Instant now = Instant.now();
    List<UUID> expired = index(1, now.minusSeconds(60));

    assertThat(reservations.claimExpiredIds(now, 10, LEASE)).containsExactlyElementsOf(expired);
    assertThat(reservations.claimExpiredIds(now.plusSeconds(30), 10, LEASE)).isEmpty();
    assertThat(reservations.claimExpiredIds(now.plus(LEASE), 10, LEASE))
        .containsExactlyElementsOf(expired);
  }

  @Test
  @DisplayName("A member removed while claimed is not added back by the claim")
  void claimDoesNotResurrectRemovedMember() {
    Instant now = Instant.now();
    UUID id = index(1, now.minusSeconds(60)).get(0);
    reservations.removeFromExpiryIndex(id);

    assertThat(reservations.claimExpiredIds(now, 10, LEASE)).isEmpty();
    assertThat(redis.opsForZSet().size(ReservationRedisRepository.EXPIRY_INDEX_KEY)).isZero();
  }

  @Test
  @DisplayName("Only one instance claims an unpaid order until the lease ends")
  void orderClaimIsExclusive() {
    UUID orderId = UUID.randomUUID();

    assertThat(reservations.claimOrderExpiry(orderId, LEASE)).isTrue();
    assertThat(reservations.claimOrderExpiry(orderId, LEASE)).isFalse();
    assertThat(redis.getExpire("order_expiry_claim:" + orderId)).isPositive();
  }
}
