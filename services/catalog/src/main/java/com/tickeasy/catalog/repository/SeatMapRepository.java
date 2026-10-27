package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.SeatMap;
import java.util.List;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface SeatMapRepository extends MongoRepository<SeatMap, ObjectId> {
  List<SeatMap> findByEventId(ObjectId eventId);

  List<SeatMap> findByEventIdInOrderByCreatedAtDesc(List<ObjectId> eventIds);
}
