package com.tickeasy.ticketing.repository;

import com.tickeasy.ticketing.model.entity.Ticket;
import jakarta.persistence.LockModeType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TicketRepository
    extends JpaRepository<Ticket, UUID>, TicketAttendeeQueryRepository {
  List<Ticket> findByOrderId(UUID id);

  List<Ticket> findByOrderIdIn(Collection<UUID> orderIds);

  boolean existsByOrderId(UUID orderId);

  List<Ticket> findByEventIdAndSessionId(UUID eventId, UUID sessionId);

  Page<Ticket> findByEventIdAndSessionId(UUID eventId, UUID sessionId, Pageable pageable);

  List<Ticket> findByEventIdAndSessionIdAndOrderIdOrderByIdAsc(
      UUID eventId, UUID sessionId, UUID orderId);

  List<Ticket> findByCustomerPhone(String phone);

  List<Ticket> findByCustomerEmail(String email);

  List<Ticket> findBySessionIdAndStatus(UUID sessionId, Ticket.Status status);

  long countByOrderIdInAndStatus(Collection<UUID> orderIds, Ticket.Status status);

  @Query(
      "select distinct t.sessionId from Ticket t "
          + "where t.orderId in :orderIds and t.status = :status")
  List<UUID> findDistinctSessionIdsByOrderIdInAndStatus(
      @Param("orderIds") Collection<UUID> orderIds, @Param("status") Ticket.Status status);

  long countBySessionIdAndStatus(UUID sessionId, Ticket.Status status);

  long countBySessionIdAndStatusNot(UUID sessionId, Ticket.Status status);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select t from Ticket t where t.id = :id")
  Optional<Ticket> findByIdForUpdate(@Param("id") UUID id);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select t from Ticket t where t.orderId = :orderId order by t.id asc")
  List<Ticket> findByOrderIdForUpdate(@Param("orderId") UUID orderId);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query(
      "select t from Ticket t where t.eventId = :eventId and t.sessionId in :sessionIds "
          + "and t.status in :statuses order by t.id asc")
  List<Ticket> findByEventIdAndSessionIdInAndStatusInForUpdate(
      @Param("eventId") UUID eventId,
      @Param("sessionIds") Collection<UUID> sessionIds,
      @Param("statuses") Collection<Ticket.Status> statuses);

  @Modifying(clearAutomatically = true, flushAutomatically = true)
  @Query(
      "update Ticket t set t.status = :checkedInStatus, t.checkedInAt = :checkedInAt "
          + "where t.id = :ticketId and t.status = :validStatus")
  int markCheckedInIfValid(
      @Param("ticketId") UUID ticketId,
      @Param("checkedInAt") Instant checkedInAt,
      @Param("validStatus") Ticket.Status validStatus,
      @Param("checkedInStatus") Ticket.Status checkedInStatus);

  default int markCheckedInIfValid(UUID ticketId, Instant checkedInAt) {
    return markCheckedInIfValid(
        ticketId, checkedInAt, Ticket.Status.VALID, Ticket.Status.CHECKED_IN);
  }

  @Query(
      value =
          "SELECT * FROM tickets t "
              + "WHERE t.event_id = :eventId AND t.session_id = :sessionId "
              + "AND (LOWER(COALESCE(t.customer_name, '')) LIKE :textPattern "
              + "     OR LOWER(t.customer_phone) LIKE :textPattern) "
              + "ORDER BY t.id ASC",
      nativeQuery = true)
  List<Ticket> searchByNameOrPhone(
      @Param("eventId") UUID eventId,
      @Param("sessionId") UUID sessionId,
      @Param("textPattern") String textPattern,
      Pageable pageable);

  @Query(
      value =
          "SELECT * FROM tickets t "
              + "WHERE t.event_id = :eventId AND t.session_id = :sessionId "
              + "AND (LOWER(COALESCE(t.customer_name, '')) LIKE :textPattern "
              + "     OR LOWER(t.customer_phone) LIKE :textPattern "
              + "     OR regexp_replace(t.customer_phone, '[^0-9]', '', 'g') LIKE :digitsPattern) "
              + "ORDER BY t.id ASC",
      nativeQuery = true)
  List<Ticket> searchByNameOrPhoneDigits(
      @Param("eventId") UUID eventId,
      @Param("sessionId") UUID sessionId,
      @Param("textPattern") String textPattern,
      @Param("digitsPattern") String digitsPattern,
      Pageable pageable);

  @Query(
      "select distinct t.ticketClassName from Ticket t "
          + "where t.eventId = :eventId and t.ticketClassName is not null "
          + "order by t.ticketClassName asc")
  List<String> findDistinctTicketClassNamesByEventId(@Param("eventId") UUID eventId);

  @Query(
      "select distinct t.ticketClassName from Ticket t "
          + "where t.eventId = :eventId and t.sessionId = :sessionId "
          + "and t.ticketClassName is not null "
          + "order by t.ticketClassName asc")
  List<String> findDistinctTicketClassNamesByEventIdAndSessionId(
      @Param("eventId") UUID eventId, @Param("sessionId") UUID sessionId);
}
