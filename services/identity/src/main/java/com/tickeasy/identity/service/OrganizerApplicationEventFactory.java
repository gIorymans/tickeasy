package com.tickeasy.identity.service;

import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Builds the version-one events of organizer application review decisions. They go to the account
 * topic, which Notification already consumes, so the applicant can be told by email and web.
 */
@Component
public class OrganizerApplicationEventFactory {

  public static final String ORGANIZATION_APPROVED = "ORGANIZATION_APPROVED";
  public static final String SUPPLEMENT_REQUESTED = "ORGANIZER_APPLICATION_SUPPLEMENT_REQUESTED";
  public static final String APPLICATION_REJECTED = "ORGANIZER_APPLICATION_REJECTED";
  public static final String SUPPLEMENT_REMINDER = "ORGANIZER_APPLICATION_SUPPLEMENT_REMINDER";
  public static final String APPLICATION_EXPIRED = "ORGANIZER_APPLICATION_EXPIRED";

  private static final String AGGREGATE_TYPE = "ORGANIZATION";

  /** The organization is active and the applicant is its representative ORG_MANAGER. */
  public OutboxMessage organizationApproved(
      Organization organization, Account applicant, OrganizationMembership membership) {
    Map<String, Object> payload = basePayload(organization, applicant);
    payload.put("displayName", organization.getDisplayName());
    payload.put("orgType", organization.getOrgType().name());
    payload.put("membershipId", membership.getId().toString());
    payload.put("approvedBy", organization.getVerifiedBy().toString());
    payload.put("approvedAt", organization.getVerifiedAt().toString());
    return message(organization, ORGANIZATION_APPROVED, payload);
  }

  public OutboxMessage supplementRequested(Organization organization, Account applicant) {
    Map<String, Object> payload = basePayload(organization, applicant);
    payload.put("fields", organization.getSupplementFields());
    payload.put("note", organization.getVerificationNote());
    payload.put("supplementDeadlineAt", organization.getSupplementDeadlineAt().toString());
    payload.put("requestedAt", organization.getVerifiedAt().toString());
    return message(organization, SUPPLEMENT_REQUESTED, payload);
  }

  /** Sent once per supplement request, a few days before its deadline. */
  public OutboxMessage supplementReminder(Organization organization, Account applicant) {
    Map<String, Object> payload = basePayload(organization, applicant);
    payload.put("fields", organization.getSupplementFields());
    payload.put("note", organization.getVerificationNote());
    payload.put("supplementDeadlineAt", organization.getSupplementDeadlineAt().toString());
    return message(organization, SUPPLEMENT_REMINDER, payload);
  }

  /** The supplement deadline passed; the applicant may start a new application. */
  public OutboxMessage applicationExpired(
      Organization organization, Account applicant, Instant expiredAt) {
    Map<String, Object> payload = basePayload(organization, applicant);
    payload.put("supplementDeadlineAt", organization.getSupplementDeadlineAt().toString());
    payload.put("expiredAt", expiredAt.toString());
    return message(organization, APPLICATION_EXPIRED, payload);
  }

  public OutboxMessage applicationRejected(Organization organization, Account applicant) {
    Map<String, Object> payload = basePayload(organization, applicant);
    payload.put("reason", organization.getRejectionReason().name());
    payload.put("note", organization.getVerificationNote());
    payload.put("rejectedAt", organization.getVerifiedAt().toString());
    return message(organization, APPLICATION_REJECTED, payload);
  }

  /** The applicant's email lets Notification send without calling back into Identity. */
  private Map<String, Object> basePayload(Organization organization, Account applicant) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("organizationId", organization.getId().toString());
    payload.put("applicantAccountId", applicant.getId().toString());
    payload.put("applicantEmail", applicant.getEmail());
    payload.put("legalName", organization.getLegalName());
    return payload;
  }

  private OutboxMessage message(
      Organization organization, String eventType, Map<String, Object> payload) {
    return OutboxMessage.builder()
        .topic(KafkaTopics.ACCOUNT_TOPIC)
        .aggregateType(AGGREGATE_TYPE)
        .aggregateId(organization.getId().toString())
        .eventType(eventType)
        .eventVersion(1)
        .payload(payload)
        .build();
  }
}
