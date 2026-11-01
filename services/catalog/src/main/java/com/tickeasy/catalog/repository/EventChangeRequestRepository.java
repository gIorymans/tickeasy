package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.EventChangeRequest;
import java.util.List;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface EventChangeRequestRepository
    extends MongoRepository<EventChangeRequest, ObjectId> {
  List<EventChangeRequest> findByEventId(UUID eventId);

  List<EventChangeRequest> findByStatus(EventChangeRequest.Status status);
}
