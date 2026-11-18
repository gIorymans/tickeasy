package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.FeeRateOverride;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface FeeRateOverrideRepository extends MongoRepository<FeeRateOverride, ObjectId> {

  Optional<FeeRateOverride> findByIdAndDeletedAtIsNull(ObjectId id);

  List<FeeRateOverride> findByScopeAndTargetIdAndDeletedAtIsNull(
      FeeRateOverride.Scope scope, UUID targetId);

  Page<FeeRateOverride> findByDeletedAtIsNull(Pageable pageable);

  Page<FeeRateOverride> findByScopeAndDeletedAtIsNull(
      FeeRateOverride.Scope scope, Pageable pageable);

  Page<FeeRateOverride> findByTargetIdAndDeletedAtIsNull(UUID targetId, Pageable pageable);

  Page<FeeRateOverride> findByScopeAndTargetIdAndDeletedAtIsNull(
      FeeRateOverride.Scope scope, UUID targetId, Pageable pageable);

  boolean existsByScopeAndTargetIdAndDeletedAtIsNull(FeeRateOverride.Scope scope, UUID targetId);
}
