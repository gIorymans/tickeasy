package com.tickeasy.ticketing.repository;

import com.tickeasy.ticketing.model.entity.Ticket;
import jakarta.persistence.LockModeType;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TicketRepository extends JpaRepository<Ticket, UUID> {
  List<Ticket> findByOrderId(UUID id);

  /** Tickets of the given orders; Booking owns the order to buyer link. */
  List<Ticket> findByOrderIdIn(Collection<UUID> orderIds);

  /** True once the tickets of the order have been issued. */
  boolean existsByOrderId(UUID orderId);

  List<Ticket> findByEventIdAndSessionId(UUID eventId, UUID sessionId);

  List<Ticket> findByCustomerPhone(String phone);

  List<Ticket> findByCustomerEmail(String email);

  List<Ticket> findBySessionIdAndStatus(UUID sessionId, Ticket.Status status);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select t from Ticket t where t.id=:id")
  Optional<Ticket> findByIdForUpdate(@Param("id") UUID id);
}
