package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.EventStaffAssignment;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

@Repository
public interface EventStaffAssignmentRepository
    extends JpaRepository<EventStaffAssignment, EventStaffAssignment.EventStaffAssignmentId> {

  List<EventStaffAssignment> findByIdMembershipId(UUID membershipId);

  List<EventStaffAssignment> findByIdMembershipIdIn(Collection<UUID> membershipIds);

  List<EventStaffAssignment> findByIdEventId(UUID eventId);

  @Modifying
  @Query("delete from EventStaffAssignment e where e.id.membershipId = :membershipId")
  void deleteByMembershipId(@Param("membershipId") UUID membershipId);
}
