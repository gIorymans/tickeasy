package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.SessionCheckinStat;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface SessionCheckinStatRepository extends JpaRepository<SessionCheckinStat, UUID> {
  List<SessionCheckinStat> findByEventId(UUID id);

  @Modifying
  @Query(
      value =
          """
            INSERT INTO session_checkin_stats (
                session_id,
                event_id,
                total_tickets,
                checked_in_tickets,
                updated_at
            ) VALUES (
                :sessionId,
                :eventId,
                :totalTicketsDelta,
                0,
                :updatedAt
            )
            ON CONFLICT (session_id) DO UPDATE SET
                total_tickets = COALESCE(session_checkin_stats.total_tickets, 0) + EXCLUDED.total_tickets,
                updated_at = EXCLUDED.updated_at
            """,
      nativeQuery = true)
  void upsertTicketsIssuedDelta(
      @Param("sessionId") UUID sessionId,
      @Param("eventId") UUID eventId,
      @Param("totalTicketsDelta") int totalTicketsDelta,
      @Param("updatedAt") Instant updatedAt);

  @Modifying
  @Query(
      value =
          """
            UPDATE session_checkin_stats
            SET total_tickets = GREATEST(COALESCE(total_tickets, 0) - :delta, 0),
                updated_at = :updatedAt
            WHERE session_id = :sessionId
            """,
      nativeQuery = true)
  void decrementTotalTickets(
      @Param("sessionId") UUID sessionId,
      @Param("delta") int delta,
      @Param("updatedAt") Instant updatedAt);

  @Modifying
  @Query(
      value =
          """
            INSERT INTO session_checkin_stats (
                session_id,
                event_id,
                total_tickets,
                checked_in_tickets,
                updated_at
            ) VALUES (
                :sessionId,
                :eventId,
                0,
                :checkedInDelta,
                :updatedAt
            )
            ON CONFLICT (session_id) DO UPDATE SET
                checked_in_tickets = COALESCE(session_checkin_stats.checked_in_tickets, 0) + EXCLUDED.checked_in_tickets,
                updated_at = EXCLUDED.updated_at
            """,
      nativeQuery = true)
  void upsertTicketCheckedInDelta(
      @Param("sessionId") UUID sessionId,
      @Param("eventId") UUID eventId,
      @Param("checkedInDelta") int checkedInDelta,
      @Param("updatedAt") Instant updatedAt);
}
