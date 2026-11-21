package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.EventChangeRequest;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface EventChangeRequestRepository
    extends MongoRepository<EventChangeRequest, ObjectId> {

  List<EventChangeRequest> findByEventId(UUID eventId);

  List<EventChangeRequest> findByEventIdOrderBySubmittedAtDesc(UUID eventId);

  List<EventChangeRequest> findByStatus(EventChangeRequest.Status status);

  Page<EventChangeRequest> findByStatus(EventChangeRequest.Status status, Pageable pageable);

  boolean existsByEventIdAndStatusIn(UUID eventId, Collection<EventChangeRequest.Status> statuses);

  Optional<EventChangeRequest> findByIdAndEventId(ObjectId id, UUID eventId);
}
