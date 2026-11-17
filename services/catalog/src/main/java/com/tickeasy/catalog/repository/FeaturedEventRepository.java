package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.FeaturedEvent;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface FeaturedEventRepository extends MongoRepository<FeaturedEvent, ObjectId> {

  List<FeaturedEvent> findAllByOrderByDisplayOrderAsc();

  Optional<FeaturedEvent> findFirstByOrderByDisplayOrderDesc();

  Optional<FeaturedEvent> findByEventId(UUID eventId);

  boolean existsByEventId(UUID eventId);

  long deleteByEventId(UUID eventId);
}
