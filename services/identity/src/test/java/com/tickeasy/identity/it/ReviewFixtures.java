package com.tickeasy.identity.it;

import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Rows for admin review integration tests, inserted with SQL so each test starts from a known
 * database state without going through the flows under test. Every call creates fresh ids, so tests
 * never collide on the partial unique indexes of organizations and memberships.
 */
final class ReviewFixtures {

  /** Seeded by V003. */
  static final UUID PLATFORM_ADMIN_ROLE = UUID.fromString("00000000-0000-0000-0000-000000000001");

  static final UUID ORG_MANAGER_ROLE = UUID.fromString("00000000-0000-0000-0000-000000000002");

  /** Seeded by V003 and renamed by V004. */
  static final UUID EVENT_MANAGER_ROLE = UUID.fromString("00000000-0000-0000-0000-000000000003");

  static final UUID CHECKIN_STAFF_ROLE = UUID.fromString("00000000-0000-0000-0000-000000000004");

  /** BCrypt of {@code P@ssw0rd}, the password of every fixture account. */
  static final String PASSWORD_HASH =
      "$2a$10$WTRZPAYAu6xaPNnvrRB48.JnpVnUoo5KsYubXXN/qCYOJp8KvAIvC";

  /** 079094012345 and 0071001234567 under the dev/test AES key of application.yml. */
  static final String ID_CARD_ENC = "lxJb2wSpfiqdHqxk6wR8MwWBp0hs9PpqI72+blA/yKjkEI/cBDCVHg==";

  static final String BANK_ACCOUNT_ENC = "lxJb2wSpfiqdHqxk6wNyMgyFpktt8/tpBR2JBneNoaUIk4kWVogayu8=";

  /** 0987654321098 under the same key; the plain value must never reach an event. */
  static final String NEW_BANK_ACCOUNT_ENC =
      "KAl5L6gjQlT28rNNeaLJUUbtmtc6sAF1F3/y+6YubQ8eGv4E0JTDJ94=";

  static final String NEW_BANK_ACCOUNT_PLAIN = "0987654321098";

  private final JdbcTemplate jdbc;

  ReviewFixtures(JdbcTemplate jdbc) {
    this.jdbc = jdbc;
  }

  UUID account(String label) {
    UUID id = UUID.randomUUID();
    jdbc.update(
        """
        INSERT INTO accounts (id, email, password_hash, display_name, full_name, phone, status,
                              terms_accepted_at, terms_version, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, NULL, 'ACTIVE', NOW(), 'v1', NOW(), NOW())
        """,
        id,
        email(label, id),
        PASSWORD_HASH,
        label,
        label);
    return id;
  }

  UUID platformAdmin(String label) {
    UUID id = account(label);
    jdbc.update(
        "INSERT INTO platform_staff_roles (account_id, role_id, assigned_at) VALUES (?, ?, NOW())",
        id,
        PLATFORM_ADMIN_ROLE);
    return id;
  }

  String emailOf(UUID accountId) {
    return jdbc.queryForObject("SELECT email FROM accounts WHERE id = ?", String.class, accountId);
  }

  /** A business application waiting in the queue (PENDING, not claimed). */
  UUID submittedApplication(UUID ownerId) {
    UUID id = UUID.randomUUID();
    jdbc.update(
        """
        INSERT INTO organizations (
          id, owner_account_id, display_name, org_type, legal_name, tax_code, address, city_code,
          legal_representative_name, id_card_number_enc, id_card_front_key, id_card_back_key,
          business_license_key, bank_code, bank_name, bank_account_no_enc, bank_account_holder,
          contact_email, contact_phone, contract_version, contract_accepted_at,
          verification_status, submitted_at, status, version, created_at, updated_at)
        VALUES (?, ?, 'IT Org', 'BUSINESS', 'Cong ty IT', ?, '1 Le Loi', 'HCM', 'Nguyen Van IT',
                ?, 'it/front.jpg', 'it/back.jpg', 'it/license.pdf', 'VCB', 'Vietcombank', ?,
                'CONG TY IT', 'it@example.com', '0900000000', 'v1.0', NOW(),
                'PENDING', NOW(), 'INACTIVE', 0, NOW(), NOW())
        """,
        id,
        ownerId,
        taxCode(),
        ID_CARD_ENC,
        BANK_ACCOUNT_ENC);
    return id;
  }

  /** An approved, active organization whose representative is {@code representativeId}. */
  UUID activeOrganization(UUID representativeId) {
    UUID id = UUID.randomUUID();
    jdbc.update(
        """
        INSERT INTO organizations (
          id, owner_account_id, display_name, org_type, legal_name, tax_code, address, city_code,
          legal_representative_name, id_card_number_enc, bank_code, bank_name,
          bank_account_no_enc, bank_account_holder, contact_email, contact_phone,
          contract_version, contract_accepted_at, verification_status, submitted_at, status,
          version, created_at, updated_at)
        VALUES (?, ?, 'IT Active Org', 'BUSINESS', 'Cong ty IT Active', ?, '29 Le Duan', 'HCM',
                'Le Van Rep', ?, 'VCB', 'Vietcombank', ?, 'CONG TY IT ACTIVE',
                'active@example.com', '0900000001', 'v1.0', NOW(), 'APPROVED', NOW(), 'ACTIVE',
                1, NOW(), NOW())
        """,
        id,
        representativeId,
        taxCode(),
        ID_CARD_ENC,
        BANK_ACCOUNT_ENC);
    membership(id, representativeId, ORG_MANAGER_ROLE, true);
    return id;
  }

  UUID membership(UUID orgId, UUID accountId, UUID roleId, boolean representative) {
    UUID id = UUID.randomUUID();
    jdbc.update(
        """
        INSERT INTO organization_memberships (id, org_id, account_id, role_id, is_representative,
                                              status, joined_at)
        VALUES (?, ?, ?, ?, ?, 'ACTIVE', NOW())
        """,
        id,
        orgId,
        accountId,
        roleId,
        representative);
    return id;
  }

  /** A PENDING request to move the organization's payouts to a new bank account. */
  UUID payoutChangeRequest(UUID orgId, UUID requesterId) {
    UUID id = UUID.randomUUID();
    String payload =
        """
        {"bankCode": "MB", "bankName": "MB Bank", "bankAccountNoEnc": "%s",
         "bankAccountHolder": "CONG TY IT ACTIVE MB", "reason": "Doi tai khoan"}
        """
            .formatted(NEW_BANK_ACCOUNT_ENC);
    jdbc.update(
        """
        INSERT INTO organization_change_requests (id, org_id, requested_by, request_type, status,
                                                  payload, version, created_at, updated_at)
        VALUES (?, ?, ?, 'LEGAL_AND_BANK_CHANGE', 'PENDING', ?::jsonb, 0, NOW(), NOW())
        """,
        id,
        orgId,
        requesterId,
        payload);
    return id;
  }

  int count(String sql, Object... args) {
    Integer count = jdbc.queryForObject(sql, Integer.class, args);
    return count == null ? 0 : count;
  }

  private static String email(String label, UUID id) {
    return label.toLowerCase().replaceAll("[^a-z0-9]+", "-") + "-" + id + "@it.tickeasy.test";
  }

  /** Ten digits, unique enough to keep the live tax code index free across runs. */
  private static String taxCode() {
    return String.valueOf(ThreadLocalRandom.current().nextLong(1_000_000_000L, 9_999_999_999L));
  }
}
