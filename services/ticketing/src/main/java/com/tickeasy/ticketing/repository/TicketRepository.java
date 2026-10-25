package com.tickeasy.ticketing.repository;

import com.tickeasy.ticketing.model.entity.Ticket;
import jakarta.persistence.LockModeType;
import java.util.*;
import org.springframework.data.jpa.repository.*;
import org.springframework.data.repository.query.Param;

public interface TicketRepository extends JpaRepository<Ticket, UUID> {
  List<Ticket> findByOrderId(UUID id);

  List<Ticket> findByEventIdAndSessionId(UUID eventId, UUID sessionId);

  List<Ticket> findByCustomerPhone(String phone);

  List<Ticket> findByCustomerEmail(String email);

  List<Ticket> findBySessionIdAndStatus(UUID sessionId, Ticket.Status status);

  @Lock(LockModeType.PESSIMISTIC_WRITE)
  @Query("select t from Ticket t where t.id=:id")
  Optional<Ticket> findByIdForUpdate(@Param("id") UUID id);
}
