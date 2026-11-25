package com.tickeasy.ticketing.model.dto;

/** Result of verifying whether an account currently holds check-in permission on an event. */
public record CheckinPermission(boolean allowed, String role) {}
