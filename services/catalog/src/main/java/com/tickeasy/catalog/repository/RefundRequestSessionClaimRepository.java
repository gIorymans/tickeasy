package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.RefundRequestSessionClaim;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface RefundRequestSessionClaimRepository
    extends MongoRepository<RefundRequestSessionClaim, String> {

  long deleteByRefundRequestId(UUID refundRequestId);
}
