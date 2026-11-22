package com.tickeasy.identity.it;

import static org.assertj.core.api.Assertions.assertThat;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.identity.service.AdminOrganizationChangeRequestService;
import com.tickeasy.identity.service.AdminOrganizerApplicationService;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.function.BiConsumer;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.RepeatedTest;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Sprint 2 checklist: two admins claim the same organizer application or legal change request at
 * the same moment; exactly one wins. Runs against real PostgreSQL, so the race is settled by the
 * optimistic lock on {@code version}, not by a mock.
 *
 * <p>Each round fires {@value #CALLS_PER_ADMIN} claims per admin from {@value #THREADS} threads
 * released together. The winner's own duplicate calls (a double click) must succeed as a no-op.
 */
class AdminReviewClaimConcurrencyIT extends BaseIdentityIntegrationTest {

  private static final int CALLS_PER_ADMIN = 4;
  private static final int THREADS = CALLS_PER_ADMIN * 2;

  @Autowired private AdminOrganizerApplicationService applications;
  @Autowired private AdminOrganizationChangeRequestService changeRequests;
  @Autowired private JdbcTemplate jdbc;

  private ReviewFixtures fixtures;
  private UUID adminA;
  private UUID adminB;

  @BeforeEach
  void setUp() {
    fixtures = new ReviewFixtures(jdbc);
    adminA = fixtures.platformAdmin("Claim Admin A");
    adminB = fixtures.platformAdmin("Claim Admin B");
  }

  @RepeatedTest(5)
  @DisplayName("Hồ sơ BTC: hai admin claim cùng lúc, chỉ một người thành công")
  void organizerApplication_concurrentClaims_exactlyOneAdminWins() throws Exception {
    UUID applicationId = fixtures.submittedApplication(fixtures.account("Applicant"));

    List<Attempt> attempts = race((admin, ignored) -> applications.claim(admin, applicationId));

    UUID winner = assertSingleWinner(attempts);
    Map<String, Object> row =
        jdbc.queryForMap(
            "SELECT verification_status, claimed_by, version FROM organizations WHERE id = ?",
            applicationId);
    assertThat(row.get("verification_status")).isEqualTo("REVIEWING");
    assertThat(row.get("claimed_by")).isEqualTo(winner);
    // One committed claim bumps the version once; losers and duplicates write nothing.
    assertThat(((Number) row.get("version")).longValue()).isEqualTo(1L);
    assertThat(claimedAuditEntries(applicationId)).isEqualTo(1);
  }

  @RepeatedTest(5)
  @DisplayName("Thay đổi pháp lý: hai admin claim cùng lúc, chỉ một người thành công")
  void legalChange_concurrentClaims_exactlyOneAdminWins() throws Exception {
    UUID representative = fixtures.account("Representative");
    UUID orgId = fixtures.activeOrganization(representative);
    UUID changeRequestId = fixtures.payoutChangeRequest(orgId, representative);

    List<Attempt> attempts = race((admin, ignored) -> changeRequests.claim(admin, changeRequestId));

    UUID winner = assertSingleWinner(attempts);
    Map<String, Object> row =
        jdbc.queryForMap(
            "SELECT status, claimed_by, version FROM organization_change_requests WHERE id = ?",
            changeRequestId);
    assertThat(row.get("status")).isEqualTo("REVIEWING");
    assertThat(row.get("claimed_by")).isEqualTo(winner);
    assertThat(((Number) row.get("version")).longValue()).isEqualTo(1L);
    assertThat(claimedAuditEntries(changeRequestId)).isEqualTo(1);
  }

  /** Releases every claim at once and records who got what. */
  private List<Attempt> race(BiConsumer<UUID, Integer> claim) throws Exception {
    ExecutorService pool = Executors.newFixedThreadPool(THREADS);
    CountDownLatch ready = new CountDownLatch(THREADS);
    CountDownLatch start = new CountDownLatch(1);
    List<Future<Attempt>> futures = new ArrayList<>();
    try {
      for (int i = 0; i < THREADS; i++) {
        UUID admin = i % 2 == 0 ? adminA : adminB;
        int call = i;
        futures.add(
            pool.submit(
                () -> {
                  ready.countDown();
                  start.await();
                  try {
                    claim.accept(admin, call);
                    return new Attempt(admin, null);
                  } catch (BusinessException exception) {
                    return new Attempt(admin, exception.getErrorCode());
                  }
                }));
      }
      assertThat(ready.await(10, TimeUnit.SECONDS)).isTrue();
      start.countDown();
      List<Attempt> attempts = new ArrayList<>();
      for (Future<Attempt> future : futures) {
        attempts.add(future.get(30, TimeUnit.SECONDS));
      }
      return attempts;
    } finally {
      pool.shutdownNow();
    }
  }

  private UUID assertSingleWinner(List<Attempt> attempts) {
    Set<UUID> winners =
        attempts.stream()
            .filter(Attempt::succeeded)
            .map(Attempt::admin)
            .collect(Collectors.toSet());
    assertThat(winners).as("admins whose claim succeeded").hasSize(1);
    UUID winner = winners.iterator().next();

    for (Attempt attempt : attempts) {
      if (attempt.admin().equals(winner)) {
        assertThat(attempt.error()).as("winner's duplicate claim").isNull();
      } else {
        assertThat(attempt.error())
            .as("loser's claim")
            .isIn(
                ErrorCode.ADMIN_ORG_APP_ALREADY_CLAIMED,
                ErrorCode.ADMIN_ORG_CHANGE_ALREADY_CLAIMED);
      }
    }
    return winner;
  }

  private int claimedAuditEntries(UUID targetId) {
    return fixtures.count(
        "SELECT COUNT(*) FROM admin_audit_logs WHERE target_id = ? AND action = 'CLAIMED'",
        targetId.toString());
  }

  private record Attempt(UUID admin, ErrorCode error) {
    boolean succeeded() {
      return error == null;
    }
  }
}
