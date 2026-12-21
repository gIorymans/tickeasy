package com.tickeasy.booking.repository;

import com.tickeasy.booking.model.entity.CatalogEventSession;
import com.tickeasy.common.enums.EventSessionStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface CatalogEventSessionRepository extends JpaRepository<CatalogEventSession, UUID> {
  List<CatalogEventSession> findByEventId(UUID eventId);

  List<CatalogEventSession> findByStatusAndEndsAtAfter(EventSessionStatus status, Instant endsAt);

  @Query(
      "select s.id as sessionId, e.id as eventId, e.saleStartAt as saleStartAt,"
          + " s.status as status from CatalogEventSession s, CatalogEvent e"
          + " where s.eventId = e.id and e.waitingRoomEnabled = true")
  List<WaitingRoomSession> findWaitingRoomSessions();

  /** Session of an event that has its waiting room turned on. */
  interface WaitingRoomSession {
    UUID getSessionId();

    UUID getEventId();

    Instant getSaleStartAt();

    EventSessionStatus getStatus();
  }
}
