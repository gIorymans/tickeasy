package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.EventChangeRequest;
import java.util.List;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface EventChangeRequestRepository
    extends MongoRepository<EventChangeRequest, ObjectId> {
  List<EventChangeRequest> findByEventId(ObjectId eventId);

  List<EventChangeRequest> findByStatus(EventChangeRequest.Status status);
}
