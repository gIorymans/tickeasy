package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.OrganizationSalesSuspension;
import java.util.UUID;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface OrganizationSalesSuspensionRepository
    extends MongoRepository<OrganizationSalesSuspension, UUID> {

  boolean existsByOrganizationIdAndActiveTrue(UUID organizationId);
}
