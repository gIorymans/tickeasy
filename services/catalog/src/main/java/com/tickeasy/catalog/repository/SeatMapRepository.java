package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.SeatMap;
import java.util.List;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.data.mongodb.repository.Query;
import org.springframework.data.mongodb.repository.Update;

public interface SeatMapRepository extends MongoRepository<SeatMap, ObjectId> {
  /** Locks a template atomically so a concurrent edit cannot overwrite the flag. */
  @Query("{ '_id': ?0 }")
  @Update("{ '$set': { 'isLocked': true } }")
  long lockById(ObjectId id);

  List<SeatMap> findByEventId(UUID eventId);

  /** Maps owned by the organization directly or through one of its events. */
  List<SeatMap> findByOrgIdOrEventIdInOrderByCreatedAtDesc(UUID orgId, List<UUID> eventIds);
}
