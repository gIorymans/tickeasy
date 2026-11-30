package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.PlatformConfigChange;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.MongoRepository;

public interface PlatformConfigChangeRepository
    extends MongoRepository<PlatformConfigChange, ObjectId> {
  Page<PlatformConfigChange> findByGroup(String group, Pageable pageable);

  Page<PlatformConfigChange> findByGroupAndScope(
      String group, PlatformConfigChange.Scope scope, Pageable pageable);

  Page<PlatformConfigChange> findByGroupAndTargetId(String group, UUID targetId, Pageable pageable);

  Page<PlatformConfigChange> findByGroupAndScopeAndTargetId(
      String group, PlatformConfigChange.Scope scope, UUID targetId, Pageable pageable);
}
