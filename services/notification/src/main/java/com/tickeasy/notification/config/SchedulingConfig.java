package com.tickeasy.notification.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Enables the scheduler that starts due broadcast campaigns. */
@Configuration
@EnableScheduling
public class SchedulingConfig {}
