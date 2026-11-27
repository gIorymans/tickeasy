package com.tickeasy.ticketing.repository;

import com.tickeasy.ticketing.model.entity.AttendeeExport;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AttendeeExportRepository extends JpaRepository<AttendeeExport, UUID> {

  Optional<AttendeeExport> findByIdAndEventIdAndOrgId(UUID id, UUID eventId, UUID orgId);
}
