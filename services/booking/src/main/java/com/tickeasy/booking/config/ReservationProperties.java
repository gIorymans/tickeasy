package com.tickeasy.booking.config;

import java.time.Duration;
import lombok.Getter;
import lombok.Setter;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;

/** Hold duration, account limit fallback and cache lifetimes of booking step 1. */
@Component
@ConfigurationProperties("tickeasy.booking.reservation")
@Getter
@Setter
public class ReservationProperties {
  /** How long a hold locks seats and GA stock (booking-reservation-business 2.2). */
  private Duration holdTtl = Duration.ofMinutes(10);

  /**
   * How long a released or expired reservation stays readable, so a repeated release or a reload of
   * the countdown still finds it.
   */
  private Duration retention = Duration.ofHours(1);

  /** Account limit of events whose sales policy keeps the platform default (null). */
  private int defaultMaxTicketsPerAccount = 1_000;

  /**
   * Lifetime of the cached event, session and ticket types of a session. A sales pause or a new
   * approval reaches buyers at most this late.
   */
  private Duration contextCacheTtl = Duration.ofSeconds(30);

  /** Lifetime of the cached seat layout of a session; seat states are always read live. */
  private Duration seatCacheTtl = Duration.ofMinutes(5);
}
