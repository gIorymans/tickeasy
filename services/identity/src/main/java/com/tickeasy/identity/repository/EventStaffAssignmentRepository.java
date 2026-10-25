package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.EventStaffAssignment;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EventStaffAssignmentRepository
    extends JpaRepository<EventStaffAssignment, EventStaffAssignment.EventStaffAssignmentId> {
  List<EventStaffAssignment> findByIdMembershipId(UUID id);

  List<EventStaffAssignment> findByIdEventId(UUID id);
}
