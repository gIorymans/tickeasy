package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.Event;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface EventRepository extends MongoRepository<Event, UUID> {

  Optional<Event> findBySlug(String slug);

  List<Event> findByOrgId(UUID orgId);

  List<Event> findByOrgIdAndDeletedAtIsNull(UUID orgId);

  List<Event> findByCategoryId(ObjectId categoryId);

  List<Event> findByStatus(Event.Status status);

  List<Event> findByIsFeaturedTrueAndStatus(Event.Status status);
}
