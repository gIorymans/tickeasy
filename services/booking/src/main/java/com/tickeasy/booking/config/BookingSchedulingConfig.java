package com.tickeasy.booking.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Runs the reservation and order expiry worker. */
@Configuration
@EnableScheduling
public class BookingSchedulingConfig {}
