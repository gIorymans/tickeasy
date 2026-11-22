package com.tickeasy.identity.service;

import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationContentRemoval;
import com.tickeasy.identity.model.entity.OrganizationSuspension;
import java.time.Instant;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

/**
 * Builds the version-one events of admin organization actions. They go to the organization topic
 * keyed by organization id, so every event of one organization is read in the order it was written.
 * Each payload lists the active organization managers so Notification can send without calling back
 * into Identity.
 *
 * <p>Suspension saga: Identity writes {@link #ORGANIZATION_SUSPENDED}; Catalog pauses the events on
 * sale and answers {@code ORGANIZATION_SALES_PAUSED}. Reactivation writes {@link
 * #ORGANIZATION_REACTIVATED}; Catalog resumes only the events that suspension paused and answers
 * {@code ORGANIZATION_SALES_RESUMED}. Both answers carry {@code organizationId}, {@code
 * suspensionId} and {@code affectedEventCount}.
 */
@Component
public class OrganizationAdminEventFactory {

  public static final String ORGANIZATION_SUSPENDED = "ORGANIZATION_SUSPENDED";
  public static final String ORGANIZATION_REACTIVATED = "ORGANIZATION_REACTIVATED";
  public static final String REPRESENTATIVE_REASSIGNED = "ORGANIZATION_REPRESENTATIVE_REASSIGNED";
  public static final String CONTENT_REMOVED = "ORGANIZATION_CONTENT_REMOVED";

  private static final String AGGREGATE_TYPE = "ORGANIZATION";

  public OutboxMessage suspended(
      Organization organization, OrganizationSuspension suspension, List<Account> managers) {
    Map<String, Object> payload = basePayload(organization, managers);
    payload.put("suspensionId", suspension.getId().toString());
    payload.put("reason", suspension.getReason());
    payload.put("suspendedBy", suspension.getSuspendedBy().toString());
    payload.put("suspendedAt", suspension.getSuspendedAt().toString());
    return message(organization, ORGANIZATION_SUSPENDED, payload);
  }

  public OutboxMessage reactivated(
      Organization organization, OrganizationSuspension suspension, List<Account> managers) {
    Map<String, Object> payload = basePayload(organization, managers);
    payload.put("suspensionId", suspension.getId().toString());
    payload.put("reason", suspension.getLiftedReason());
    payload.put("reactivatedBy", suspension.getLiftedBy().toString());
    payload.put("reactivatedAt", suspension.getLiftedAt().toString());
    return message(organization, ORGANIZATION_REACTIVATED, payload);
  }

  public OutboxMessage representativeReassigned(
      Organization organization,
      UUID previousRepresentativeId,
      UUID newRepresentativeId,
      UUID reassignedBy,
      Instant reassignedAt,
      List<Account> managers) {
    Map<String, Object> payload = basePayload(organization, managers);
    payload.put("previousRepresentativeAccountId", previousRepresentativeId.toString());
    payload.put("newRepresentativeAccountId", newRepresentativeId.toString());
    payload.put("reassignedBy", reassignedBy.toString());
    payload.put("reassignedAt", reassignedAt.toString());
    return message(organization, REPRESENTATIVE_REASSIGNED, payload);
  }

  public OutboxMessage contentRemoved(
      Organization organization, OrganizationContentRemoval removal, List<Account> managers) {
    Map<String, Object> payload = basePayload(organization, managers);
    payload.put("removalId", removal.getId().toString());
    payload.put("field", removal.getField().name());
    payload.put("reason", removal.getReason());
    payload.put("removedBy", removal.getRemovedBy().toString());
    payload.put("removedAt", removal.getRemovedAt().toString());
    return message(organization, CONTENT_REMOVED, payload);
  }

  private Map<String, Object> basePayload(Organization organization, List<Account> managers) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("organizationId", organization.getId().toString());
    payload.put("organizationName", organization.getDisplayName());
    payload.put("legalName", organization.getLegalName());
    payload.put("recipients", recipients(managers));
    return payload;
  }

  private List<Map<String, String>> recipients(List<Account> managers) {
    List<Map<String, String>> recipients = new ArrayList<>();
    for (Account manager : managers) {
      Map<String, String> recipient = new LinkedHashMap<>();
      recipient.put("accountId", manager.getId().toString());
      recipient.put("email", manager.getEmail());
      recipient.put("fullName", manager.getFullName());
      recipients.add(recipient);
    }
    return recipients;
  }

  private OutboxMessage message(
      Organization organization, String eventType, Map<String, Object> payload) {
    return OutboxMessage.builder()
        .topic(KafkaTopics.ORGANIZATION_TOPIC)
        .aggregateType(AGGREGATE_TYPE)
        .aggregateId(organization.getId().toString())
        .eventType(eventType)
        .eventVersion(1)
        .payload(payload)
        .build();
  }
}
