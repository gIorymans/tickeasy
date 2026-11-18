package com.tickeasy.booking.model.value;

/** Zone of a session seat map as Catalog sent it; {@code type} is {@code SEATED} or {@code GA}. */
public record ZoneSnapshot(String id, String name, String color, String type, Integer capacity) {}
