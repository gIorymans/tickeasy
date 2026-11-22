package com.tickeasy.identity.service;

import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationChangeRequest;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * Builds the version-one events of legal change review decisions. They go to the account topic,
 * which Notification already consumes, and carry recipient emails so Notification can send without
 * calling back into Identity. Bank account and ID card numbers are never put in an event.
 */
@Component
public class OrganizationChangeRequestEventFactory {

  public static final String LEGAL_CHANGE_APPROVED = "ORGANIZATION_LEGAL_CHANGE_APPROVED";
  public static final String SUPPLEMENT_REQUESTED =
      "ORGANIZATION_LEGAL_CHANGE_SUPPLEMENT_REQUESTED";
  public static final String LEGAL_CHANGE_REJECTED = "ORGANIZATION_LEGAL_CHANGE_REJECTED";

  private static final String AGGREGATE_TYPE = "ORGANIZATION";

  /**
   * The new legal data is in effect. When the payout account changed, {@code managerEmails} lists
   * every active organization manager, who must all be told (account-authorization-business.md
   * 3.5); otherwise it is empty.
   */
  public OutboxMessage legalChangeApproved(
      OrganizationChangeRequest changeRequest,
      Organization organization,
      Account requester,
      List<String> changedFields,
      boolean payoutAccountChanged,
      List<String> managerEmails) {
    Map<String, Object> payload = basePayload(changeRequest, organization, requester);
    payload.put("changedFields", changedFields);
    payload.put("payoutAccountChanged", payoutAccountChanged);
    payload.put("bankName", payoutAccountChanged ? organization.getBankName() : null);
    payload.put("managerEmails", managerEmails);
    payload.put("approvedBy", changeRequest.getReviewedBy().toString());
    payload.put("approvedAt", changeRequest.getReviewedAt().toString());
    return message(organization, LEGAL_CHANGE_APPROVED, payload);
  }

  public OutboxMessage supplementRequested(
      OrganizationChangeRequest changeRequest, Organization organization, Account requester) {
    Map<String, Object> payload = basePayload(changeRequest, organization, requester);
    payload.put("fields", changeRequest.getSupplementFields());
    payload.put("note", changeRequest.getNote());
    payload.put("supplementDeadlineAt", changeRequest.getSupplementDeadlineAt().toString());
    payload.put("requestedAt", changeRequest.getReviewedAt().toString());
    return message(organization, SUPPLEMENT_REQUESTED, payload);
  }

  public OutboxMessage legalChangeRejected(
      OrganizationChangeRequest changeRequest, Organization organization, Account requester) {
    Map<String, Object> payload = basePayload(changeRequest, organization, requester);
    payload.put("reason", changeRequest.getRejectionReason().name());
    payload.put("note", changeRequest.getNote());
    payload.put("rejectedAt", changeRequest.getReviewedAt().toString());
    return message(organization, LEGAL_CHANGE_REJECTED, payload);
  }

  private Map<String, Object> basePayload(
      OrganizationChangeRequest changeRequest, Organization organization, Account requester) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("organizationId", organization.getId().toString());
    payload.put("changeRequestId", changeRequest.getId().toString());
    payload.put("requesterAccountId", requester.getId().toString());
    payload.put("requesterEmail", requester.getEmail());
    payload.put("legalName", organization.getLegalName());
    payload.put("displayName", organization.getDisplayName());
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
