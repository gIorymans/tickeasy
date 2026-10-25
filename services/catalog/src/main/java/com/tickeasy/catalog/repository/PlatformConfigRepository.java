package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.PlatformConfig;
import java.util.Optional;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface PlatformConfigRepository extends MongoRepository<PlatformConfig, ObjectId> {
  Optional<PlatformConfig> findByKey(String key);
}
