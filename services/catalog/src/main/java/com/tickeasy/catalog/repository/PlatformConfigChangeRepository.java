package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.PlatformConfigChange;
import org.bson.types.ObjectId;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface PlatformConfigChangeRepository
    extends MongoRepository<PlatformConfigChange, ObjectId> {
  Page<PlatformConfigChange> findByGroup(String group, Pageable pageable);
}
