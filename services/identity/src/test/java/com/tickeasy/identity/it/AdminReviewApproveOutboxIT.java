package com.tickeasy.identity.it;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.awaitility.Awaitility.await;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.identity.service.AdminOrganizationChangeRequestService;
import com.tickeasy.identity.service.AdminOrganizerApplicationService;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.HashSet;
import java.util.Map;
import java.util.Properties;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicReference;
import org.apache.kafka.clients.consumer.ConsumerConfig;
import org.apache.kafka.clients.consumer.ConsumerRecord;
import org.apache.kafka.clients.consumer.KafkaConsumer;
import org.apache.kafka.common.header.Header;
import org.apache.kafka.common.serialization.StringDeserializer;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Sprint 2 checklist: approving an organizer application or a legal change writes the new state and
 * its outbox event in one transaction, and the relay delivers the event to Kafka in the shared
 * envelope (event_id, event_type, event_version, occurred_at, producer, correlation_id,
 * causation_id, payload).
 */
class AdminReviewApproveOutboxIT extends BaseIdentityIntegrationTest {

  private static final Set<String> ENVELOPE_FIELDS =
      Set.of(
          "event_id",
          "event_type",
          "event_version",
          "occurred_at",
          "producer",
          "correlation_id",
          "causation_id",
          "payload");

  @Autowired private AdminOrganizerApplicationService applications;
  @Autowired private AdminOrganizationChangeRequestService changeRequests;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private PlatformTransactionManager transactionManager;
  @Autowired private ObjectMapper objectMapper;

  private ReviewFixtures fixtures;
  private UUID admin;

  @BeforeEach
  void setUp() {
    fixtures = new ReviewFixtures(jdbc);
    admin = fixtures.platformAdmin("Approve Admin");
  }

  @Nested
  class OrganizerApplication {

    @Test
    @DisplayName(
        "Duyệt hồ sơ BTC: tổ chức, membership và outbox ghi cùng transaction; event lên Kafka đúng schema")
    void approve_commitsStateAndOutboxTogether_andRelayPublishesEnvelope() throws Exception {
      UUID applicant = fixtures.account("Applicant Approve");
      UUID applicationId = fixtures.submittedApplication(applicant);
      applications.claim(admin, applicationId);

      applications.approve(admin, applicationId);

      Map<String, Object> organization =
          jdbc.queryForMap(
              "SELECT verification_status, status, claimed_by FROM organizations WHERE id = ?",
              applicationId);
      assertThat(organization.get("verification_status")).isEqualTo("APPROVED");
      assertThat(organization.get("status")).isEqualTo("ACTIVE");
      assertThat(organization.get("claimed_by")).isNull();
      Map<String, Object> membership =
          jdbc.queryForMap(
              "SELECT id, is_representative, status FROM organization_memberships"
                  + " WHERE org_id = ? AND account_id = ?",
              applicationId,
              applicant);
      assertThat(membership.get("is_representative")).isEqualTo(true);
      assertThat(membership.get("status")).isEqualTo("ACTIVE");

      UUID eventId = outboxEventId(applicationId, "ORGANIZATION_APPROVED");
      JsonNode envelope = consumeEnvelope(eventId, applicationId);
      assertEnvelope(envelope, eventId, "ORGANIZATION_APPROVED");
      JsonNode payload = envelope.get("payload");
      assertThat(payload.get("organizationId").asText()).isEqualTo(applicationId.toString());
      assertThat(payload.get("applicantAccountId").asText()).isEqualTo(applicant.toString());
      assertThat(payload.get("applicantEmail").asText()).isEqualTo(fixtures.emailOf(applicant));
      assertThat(payload.get("membershipId").asText()).isEqualTo(membership.get("id").toString());
      assertThat(payload.get("approvedBy").asText()).isEqualTo(admin.toString());
      assertPublished(eventId);
      assertThat(audit(applicationId, "APPROVED")).isEqualTo(1);
    }

    @Test
    @DisplayName("Duyệt hồ sơ BTC lỗi giữa chừng: rollback cả trạng thái, membership lẫn outbox")
    void approve_failingTransaction_leavesNeitherStateNorOutbox() {
      UUID applicant = fixtures.account("Applicant Rollback");
      UUID applicationId = fixtures.submittedApplication(applicant);
      applications.claim(admin, applicationId);

      assertThatThrownBy(
              () ->
                  new TransactionTemplate(transactionManager)
                      .executeWithoutResult(
                          status -> {
                            applications.approve(admin, applicationId);
                            throw new IllegalStateException("Simulated failure before commit");
                          }))
          .hasMessageContaining("Simulated failure");

      assertThat(
              jdbc.queryForObject(
                  "SELECT verification_status FROM organizations WHERE id = ?",
                  String.class,
                  applicationId))
          .isEqualTo("REVIEWING");
      assertThat(
              fixtures.count(
                  "SELECT COUNT(*) FROM organization_memberships WHERE org_id = ?", applicationId))
          .isZero();
      assertThat(outboxCount(applicationId, "ORGANIZATION_APPROVED")).isZero();
      assertThat(audit(applicationId, "APPROVED")).isZero();
    }
  }

  @Nested
  class LegalChange {

    @Test
    @DisplayName(
        "Duyệt thay đổi pháp lý: tổ chức và outbox ghi cùng transaction; event lên Kafka đúng schema")
    void approve_commitsOrganizationAndOutboxTogether_andRelayPublishesEnvelope() throws Exception {
      UUID representative = fixtures.account("Representative Approve");
      UUID orgId = fixtures.activeOrganization(representative);
      UUID manager = fixtures.account("Manager Approve");
      fixtures.membership(orgId, manager, ReviewFixtures.ORG_MANAGER_ROLE, false);
      UUID changeRequestId = fixtures.payoutChangeRequest(orgId, representative);
      changeRequests.claim(admin, changeRequestId);

      changeRequests.approve(admin, changeRequestId);

      Map<String, Object> organization =
          jdbc.queryForMap(
              "SELECT bank_code, bank_name, bank_account_no_enc, bank_account_holder"
                  + " FROM organizations WHERE id = ?",
              orgId);
      assertThat(organization.get("bank_code")).isEqualTo("MB");
      assertThat(organization.get("bank_name")).isEqualTo("MB Bank");
      assertThat(organization.get("bank_account_no_enc"))
          .isEqualTo(ReviewFixtures.NEW_BANK_ACCOUNT_ENC);
      assertThat(organization.get("bank_account_holder")).isEqualTo("CONG TY IT ACTIVE MB");
      assertThat(
              jdbc.queryForObject(
                  "SELECT status FROM organization_change_requests WHERE id = ?",
                  String.class,
                  changeRequestId))
          .isEqualTo("APPROVED");

      UUID eventId = outboxEventId(orgId, "ORGANIZATION_LEGAL_CHANGE_APPROVED");
      ConsumerRecord<String, String> record = consumeRecord(eventId, orgId);
      JsonNode envelope = objectMapper.readTree(record.value());
      assertEnvelope(envelope, eventId, "ORGANIZATION_LEGAL_CHANGE_APPROVED");
      JsonNode payload = envelope.get("payload");
      assertThat(payload.get("changeRequestId").asText()).isEqualTo(changeRequestId.toString());
      assertThat(payload.get("payoutAccountChanged").asBoolean()).isTrue();
      Set<String> managerEmails = new HashSet<>();
      payload.get("managerEmails").forEach(email -> managerEmails.add(email.asText()));
      // Business rule 3.5: every organization manager hears about a new payout account.
      assertThat(managerEmails)
          .containsExactlyInAnyOrder(fixtures.emailOf(representative), fixtures.emailOf(manager));
      // Bank account numbers, plain or encrypted, never leave Identity.
      assertThat(record.value())
          .doesNotContain(ReviewFixtures.NEW_BANK_ACCOUNT_PLAIN)
          .doesNotContain(ReviewFixtures.NEW_BANK_ACCOUNT_ENC);
      assertPublished(eventId);
      assertThat(audit(changeRequestId, "APPROVED")).isEqualTo(1);
    }

    @Test
    @DisplayName("Duyệt thay đổi pháp lý lỗi giữa chừng: tổ chức giữ thông tin cũ, không có outbox")
    void approve_failingTransaction_keepsOldLegalDataAndNoOutbox() {
      UUID representative = fixtures.account("Representative Rollback");
      UUID orgId = fixtures.activeOrganization(representative);
      UUID changeRequestId = fixtures.payoutChangeRequest(orgId, representative);
      changeRequests.claim(admin, changeRequestId);

      assertThatThrownBy(
              () ->
                  new TransactionTemplate(transactionManager)
                      .executeWithoutResult(
                          status -> {
                            changeRequests.approve(admin, changeRequestId);
                            throw new IllegalStateException("Simulated failure before commit");
                          }))
          .hasMessageContaining("Simulated failure");

      assertThat(
              jdbc.queryForObject(
                  "SELECT bank_account_no_enc FROM organizations WHERE id = ?",
                  String.class,
                  orgId))
          .isEqualTo(ReviewFixtures.BANK_ACCOUNT_ENC);
      assertThat(
              jdbc.queryForObject(
                  "SELECT status FROM organization_change_requests WHERE id = ?",
                  String.class,
                  changeRequestId))
          .isEqualTo("REVIEWING");
      assertThat(outboxCount(orgId, "ORGANIZATION_LEGAL_CHANGE_APPROVED")).isZero();
      assertThat(audit(changeRequestId, "APPROVED")).isZero();
    }
  }

  private UUID outboxEventId(UUID aggregateId, String eventType) {
    return jdbc.queryForObject(
        "SELECT id FROM outbox_events WHERE aggregate_id = ? AND event_type = ?",
        UUID.class,
        aggregateId.toString(),
        eventType);
  }

  private int outboxCount(UUID aggregateId, String eventType) {
    return fixtures.count(
        "SELECT COUNT(*) FROM outbox_events WHERE aggregate_id = ? AND event_type = ?",
        aggregateId.toString(),
        eventType);
  }

  private int audit(UUID targetId, String action) {
    return fixtures.count(
        "SELECT COUNT(*) FROM admin_audit_logs WHERE target_id = ? AND action = ?",
        targetId.toString(),
        action);
  }

  private void assertPublished(UUID eventId) {
    await()
        .atMost(Duration.ofSeconds(15))
        .untilAsserted(
            () ->
                assertThat(
                        jdbc.queryForObject(
                            "SELECT status FROM outbox_events WHERE id = ?", String.class, eventId))
                    .isEqualTo("PUBLISHED"));
  }

  private JsonNode consumeEnvelope(UUID eventId, UUID aggregateId) throws Exception {
    return objectMapper.readTree(consumeRecord(eventId, aggregateId).value());
  }

  /** Reads the account topic from the start until the record carrying {@code eventId} arrives. */
  private ConsumerRecord<String, String> consumeRecord(UUID eventId, UUID aggregateId) {
    Properties properties = new Properties();
    properties.put(ConsumerConfig.BOOTSTRAP_SERVERS_CONFIG, KAFKA.getBootstrapServers());
    properties.put(ConsumerConfig.GROUP_ID_CONFIG, "it-" + UUID.randomUUID());
    properties.put(ConsumerConfig.AUTO_OFFSET_RESET_CONFIG, "earliest");
    properties.put(ConsumerConfig.KEY_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
    properties.put(ConsumerConfig.VALUE_DESERIALIZER_CLASS_CONFIG, StringDeserializer.class);
    AtomicReference<ConsumerRecord<String, String>> found = new AtomicReference<>();
    try (KafkaConsumer<String, String> consumer = new KafkaConsumer<>(properties)) {
      consumer.subscribe(Set.of(KafkaTopics.ACCOUNT_TOPIC));
      await()
          .atMost(Duration.ofSeconds(30))
          .until(
              () -> {
                for (ConsumerRecord<String, String> record :
                    consumer.poll(Duration.ofMillis(500))) {
                  if (eventId.toString().equals(header(record, "event_id"))) {
                    found.set(record);
                  }
                }
                return found.get() != null;
              });
    }
    ConsumerRecord<String, String> record = found.get();
    // Events of one aggregate share a key, hence a partition.
    assertThat(record.key()).isEqualTo(aggregateId.toString());
    return record;
  }

  private void assertEnvelope(JsonNode envelope, UUID eventId, String eventType) {
    Set<String> fields = new HashSet<>();
    envelope.fieldNames().forEachRemaining(fields::add);
    assertThat(fields).isEqualTo(ENVELOPE_FIELDS);
    assertThat(envelope.get("event_id").asText()).isEqualTo(eventId.toString());
    assertThat(envelope.get("event_type").asText()).isEqualTo(eventType);
    assertThat(envelope.get("event_version").asInt()).isEqualTo(1);
    assertThat(Instant.parse(envelope.get("occurred_at").asText()))
        .isBeforeOrEqualTo(Instant.now());
    assertThat(envelope.get("producer").asText()).isEqualTo("identity-service");
    assertThat(envelope.get("payload").isObject()).isTrue();
  }

  private static String header(ConsumerRecord<String, String> record, String name) {
    Header header = record.headers().lastHeader(name);
    return header == null ? null : new String(header.value(), StandardCharsets.UTF_8);
  }
}
