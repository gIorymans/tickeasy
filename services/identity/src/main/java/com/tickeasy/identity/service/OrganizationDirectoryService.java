package com.tickeasy.identity.service;

import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.repository.OrganizationRepository;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Read-only organization directory used by other services through gRPC. */
@Service
@RequiredArgsConstructor
public class OrganizationDirectoryService {
  private final OrganizationRepository organizations;

  /**
   * Returns the display name of each known organization. Unknown identifiers and organizations that
   * have no display name yet (unsubmitted drafts) are left out.
   */
  @Transactional(readOnly = true)
  public List<Summary> findSummaries(Collection<UUID> organizationIds) {
    if (organizationIds.isEmpty()) {
      return List.of();
    }
    List<Organization> found = organizations.findAllById(organizationIds);
    List<Summary> summaries = new ArrayList<>();
    for (Organization organization : found) {
      if (organization.getDisplayName() != null) {
        summaries.add(new Summary(organization.getId(), organization.getDisplayName()));
      }
    }
    return summaries;
  }

  /** Public identity of one organization. */
  public record Summary(UUID organizationId, String displayName) {}
}
