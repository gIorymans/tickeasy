package com.tickeasy.catalog.outbox;

import java.time.Instant;
import java.util.List;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface CatalogOutboxRepository extends MongoRepository<CatalogOutboxRecord, ObjectId> {

  List<CatalogOutboxRecord> findByStatusAndNextAttemptAtLessThanEqualOrderByOccurredAtAsc(
      CatalogOutboxRecord.Status status, Instant nextAttemptAt);
}
