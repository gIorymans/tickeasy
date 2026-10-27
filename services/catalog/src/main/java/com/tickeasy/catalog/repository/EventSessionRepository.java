package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.EventSession;
import java.time.Instant;
import java.util.List;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface EventSessionRepository extends MongoRepository<EventSession, ObjectId> {

  List<EventSession> findByEventId(ObjectId eventId);

  List<EventSession> findByEventIdAndStatus(ObjectId eventId, EventSession.Status status);

  List<EventSession> findByStartsAtBetween(Instant from, Instant to);

  boolean existsBySeatMapId(ObjectId seatMapId);
}
