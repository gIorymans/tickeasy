package com.tickeasy.identity.repository;

import com.tickeasy.identity.model.entity.OrganizationChangeRequest;
import com.tickeasy.identity.model.enums.ChangeRequestStatus;
import com.tickeasy.identity.model.enums.ChangeRequestType;
import java.time.Instant;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.stereotype.Repository;

@Repository
public interface OrganizationChangeRequestRepository
    extends JpaRepository<OrganizationChangeRequest, UUID>,
        JpaSpecificationExecutor<OrganizationChangeRequest> {

  List<OrganizationChangeRequest> findByOrgIdAndRequestTypeOrderByCreatedAtDesc(
      UUID orgId, ChangeRequestType requestType);

  boolean existsByOrgIdAndRequestTypeAndStatusIn(
      UUID orgId, ChangeRequestType requestType, Collection<ChangeRequestStatus> statuses);

  long countByStatusIn(Collection<ChangeRequestStatus> statuses);

  long countByStatusInAndCreatedAtBefore(
      Collection<ChangeRequestStatus> statuses, Instant createdBefore);
}
