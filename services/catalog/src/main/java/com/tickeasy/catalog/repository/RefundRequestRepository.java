package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.RefundRequest;
import java.util.Collection;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface RefundRequestRepository extends MongoRepository<RefundRequest, UUID> {

  Page<RefundRequest> findByEventIdAndOrgId(UUID eventId, UUID orgId, Pageable pageable);

  Page<RefundRequest> findByEventIdAndOrgIdAndStatus(
      UUID eventId, UUID orgId, RefundRequest.Status status, Pageable pageable);

  /** A foreign or missing request are indistinguishable to the organization. */
  Optional<RefundRequest> findByIdAndEventIdAndOrgId(UUID id, UUID eventId, UUID orgId);

  long countByEventIdAndStatusIn(UUID eventId, Collection<RefundRequest.Status> statuses);
}
