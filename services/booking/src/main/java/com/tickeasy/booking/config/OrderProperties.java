package com.tickeasy.booking.config;

import java.time.Duration;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/** Payment window of orders and the expiry worker (ticket-reservation-flow.md 2.5). */
@Component
@ConfigurationProperties("tickeasy.booking.order")
@Getter
@Setter
public class OrderProperties {
  /**
   * Wait after {@code expires_at} before an unpaid order is cancelled, so a payment made in the
   * last seconds can still arrive (2 to 3 minutes). Keep it equal to the Payment session grace.
   */
  private Duration paymentGrace = Duration.ofMinutes(3);

  /**
   * Extra lifetime of seat locks and voucher holds after the grace, so they never run out before
   * the worker cancels the order and gives them back.
   */
  private Duration holdMargin = Duration.ofMinutes(2);

  /** Pause between two runs of the expiry worker. */
  private Duration expiryWorkerDelay = Duration.ofSeconds(15);

  /**
   * Reservations or orders one Booking instance claims at a time. A run keeps claiming batches
   * while they come back full, so this bounds a single step, not the throughput.
   */
  private int expiryBatchSize = 50;

  /**
   * How long a claimed reservation or order stays out of the other instances' reach. Work left by
   * an instance that stopped mid-batch is picked up again once the lease ends.
   */
  private Duration expiryClaimLease = Duration.ofMinutes(1);

  /** Longest a run keeps draining a backlog before it yields to the next scheduled run. */
  private Duration expiryRunBudget = Duration.ofSeconds(10);

  /**
   * Share of the connection pool in use at which a run stops after its first batch, leaving the
   * connections to requests. A request waiting for a connection stops it too.
   */
  private double expiryPoolBusyRatio = 0.75;
}
