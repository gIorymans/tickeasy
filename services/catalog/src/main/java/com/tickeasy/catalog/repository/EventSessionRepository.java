package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.EventSession;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface EventSessionRepository extends MongoRepository<EventSession, ObjectId> {

  List<EventSession> findByEventId(UUID eventId);

  List<EventSession> findByEventIdIn(List<UUID> eventIds);

  /** Public read: sessions in schedule order, excluding soft-deleted drafts. */
  List<EventSession> findByEventIdAndDeletedAtIsNullOrderByStartsAtAscSessionNoAsc(UUID eventId);

  /** One undeleted session of the event; foreign or missing sessions are indistinguishable. */
  Optional<EventSession> findByIdAndEventIdAndDeletedAtIsNull(ObjectId id, UUID eventId);

  /** The session with the highest number, soft-deleted ones included so numbers are not reused. */
  Optional<EventSession> findFirstByEventIdOrderBySessionNoDesc(UUID eventId);

  List<EventSession> findByEventIdAndStatus(
      UUID eventId, com.tickeasy.common.enums.EventSessionStatus status);

  List<EventSession> findByStartsAtBetween(Instant from, Instant to);

  boolean existsBySeatMapId(ObjectId seatMapId);
}
