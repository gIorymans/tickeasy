package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.Event;
import java.util.List;
import java.util.Optional;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface EventRepository extends MongoRepository<Event, ObjectId> {

  Optional<Event> findBySlug(String slug);

  List<Event> findByOrgId(ObjectId orgId);

  List<Event> findByCategoryId(ObjectId categoryId);

  List<Event> findByStatus(Event.Status status);

  List<Event> findByIsFeaturedTrueAndStatus(Event.Status status);
}
