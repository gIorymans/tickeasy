package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.SeatMap;
import java.util.List;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface SeatMapRepository extends MongoRepository<SeatMap, ObjectId> {
  List<SeatMap> findByEventId(UUID eventId);

  List<SeatMap> findByEventIdInOrderByCreatedAtDesc(List<UUID> eventIds);
}
