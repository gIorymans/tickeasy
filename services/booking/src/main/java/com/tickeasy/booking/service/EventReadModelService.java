package com.tickeasy.booking.service;

import com.tickeasy.booking.model.dto.catalog.EventApprovedPayload;
import java.util.UUID;

/** Keeps the Booking copy of approved Catalog events and the Redis stock of their sessions. */
public interface EventReadModelService {

  /**
   * Applies an {@code EVENT_APPROVED} snapshot: upserts the event, ticket types, sessions and
   * seats, then initializes the Redis stock of every scheduled session. A snapshot older than the
   * applied revision is ignored.
   */
  void applyEventApproved(EventApprovedPayload payload);

  /**
   * Rebuilds the Redis stock of every scheduled session that has none, e.g. after Redis lost its
   * data (ADR-0005). Stock comes from the read model minus the tickets of orders that take it; the
   * seats of unpaid orders are locked again for their reservation, so paying still sells them.
   *
   * @return number of sessions rebuilt
   */
  int rebuildMissingStock();

  /**
   * Rebuilds the Redis stock of one session right away when it has none, so a payment arriving
   * before the next {@link #rebuildMissingStock()} is not mistaken for one whose tickets are gone.
   * A session that is no longer scheduled or has ended gets no stock.
   */
  void ensureStock(UUID sessionId);
}
