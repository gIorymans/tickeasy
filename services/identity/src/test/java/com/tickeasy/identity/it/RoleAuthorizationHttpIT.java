package com.tickeasy.identity.it;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Sprint 2 checklist, Identity half of "Phân quyền Gateway và Identity": each role calls real
 * endpoints over HTTP with the identity headers the gateway forwards after verifying a JWT, and
 * only reaches the APIs of its role (account-authorization-business.md 6.2 and 7.1). Roles are read
 * from the database; the gateway's role header is never trusted.
 *
 * <p>The gateway half (JWT verification, stripping client-supplied identity headers) runs against
 * the running services with {@code docs/04-testing/scripts/run-s2-identity-authz.py}.
 */
class RoleAuthorizationHttpIT extends BaseIdentityIntegrationTest {

  private static final String USER_ID = "X-User-Id";
  private static final String USER_ROLE = "X-User-Role";

  @Autowired private TestRestTemplate rest;
  @Autowired private JdbcTemplate jdbc;
  @Autowired private ObjectMapper objectMapper;

  private UUID representative;
  private UUID manager;
  private UUID eventManager;
  private UUID checkinStaff;
  private UUID platformAdmin;
  private UUID buyer;

  @BeforeEach
  void setUp() {
    ReviewFixtures fixtures = new ReviewFixtures(jdbc);
    representative = fixtures.account("Authz Representative");
    UUID orgId = fixtures.activeOrganization(representative);
    manager = fixtures.account("Authz Manager");
    fixtures.membership(orgId, manager, ReviewFixtures.ORG_MANAGER_ROLE, false);
    eventManager = fixtures.account("Authz Event Manager");
    fixtures.membership(orgId, eventManager, ReviewFixtures.EVENT_MANAGER_ROLE, false);
    checkinStaff = fixtures.account("Authz Checkin");
    fixtures.membership(orgId, checkinStaff, ReviewFixtures.CHECKIN_STAFF_ROLE, false);
    platformAdmin = fixtures.platformAdmin("Authz Admin");
    buyer = fixtures.account("Authz Buyer");
  }

  @ParameterizedTest(name = "{0} {1} as {2} -> {3} {4}")
  @CsvSource({
    // Nhân sự: xem danh sách thành viên (Quản lý, NV quản lý sự kiện)
    "GET,   /api/v1/organizations/current/members, REPRESENTATIVE, 200, ",
    "GET,   /api/v1/organizations/current/members, ORG_MANAGER,    200, ",
    "GET,   /api/v1/organizations/current/members, EVENT_MANAGER,  200, ",
    "GET,   /api/v1/organizations/current/members, CHECKIN_STAFF,  403, ERR_FORBIDDEN",
    "GET,   /api/v1/organizations/current/members, BUYER,          403, ORG_NOT_MEMBER",
    "GET,   /api/v1/organizations/current/members, PLATFORM_ADMIN, 403, ORG_NOT_MEMBER",
    // Tổ chức: xem pháp lý và tài khoản nhận tiền (Quản lý)
    "GET,   /api/v1/organizations/current/legal-profile, ORG_MANAGER,   200, ",
    "GET,   /api/v1/organizations/current/legal-profile, EVENT_MANAGER, 403, ERR_FORBIDDEN",
    "GET,   /api/v1/organizations/current/legal-profile, CHECKIN_STAFF, 403, ERR_FORBIDDEN",
    // Tổ chức: sửa thông tin hiển thị (Quản lý)
    "PATCH, /api/v1/organizations/current, ORG_MANAGER,   200, ",
    "PATCH, /api/v1/organizations/current, EVENT_MANAGER, 403, ERR_FORBIDDEN",
    "PATCH, /api/v1/organizations/current, CHECKIN_STAFF, 403, ERR_FORBIDDEN",
    // Nhân sự: quản lý lời mời (Quản lý)
    "GET,   /api/v1/organizations/current/invitations, ORG_MANAGER,   200, ",
    "GET,   /api/v1/organizations/current/invitations, EVENT_MANAGER, 403, ERR_FORBIDDEN",
    "GET,   /api/v1/organizations/current/invitations, CHECKIN_STAFF, 403, ERR_FORBIDDEN",
    // Tổ chức: yêu cầu thay đổi pháp lý chỉ Người đại diện gửi được; Quản lý chỉ xem
    "GET,   /api/v1/organizations/current/change-requests, ORG_MANAGER,   200, ",
    "GET,   /api/v1/organizations/current/change-requests, EVENT_MANAGER, 403, ERR_FORBIDDEN",
    // Quản lý nền tảng (7.1)
    "GET,   /api/v1/platform-staff/me, PLATFORM_ADMIN, 200, ",
    "GET,   /api/v1/platform-staff/me, REPRESENTATIVE, 403, IDENTITY_PLATFORM_STAFF_REQUIRED",
    "GET,   /api/v1/platform-staff/me, BUYER,          403, IDENTITY_PLATFORM_STAFF_REQUIRED",
    "GET,   /api/v1/admin/queue-counts, PLATFORM_ADMIN, 200, ",
    "GET,   /api/v1/admin/queue-counts, ORG_MANAGER,    403, IDENTITY_PLATFORM_STAFF_REQUIRED",
    "GET,   /api/v1/admin/organizer-applications, PLATFORM_ADMIN, 200, ",
    "GET,   /api/v1/admin/organizer-applications, REPRESENTATIVE, 403, IDENTITY_PLATFORM_STAFF_REQUIRED",
    "GET,   /api/v1/admin/organizer-applications, CHECKIN_STAFF,  403, IDENTITY_PLATFORM_STAFF_REQUIRED",
    "GET,   /api/v1/admin/organizer-applications, BUYER,          403, IDENTITY_PLATFORM_STAFF_REQUIRED",
    "GET,   /api/v1/admin/organization-change-requests, PLATFORM_ADMIN, 200, ",
    "GET,   /api/v1/admin/organization-change-requests, REPRESENTATIVE, 403, IDENTITY_PLATFORM_STAFF_REQUIRED",
    "GET,   /api/v1/admin/organization-change-requests, BUYER,          403, IDENTITY_PLATFORM_STAFF_REQUIRED",
    "GET,   /api/v1/admin/audit-logs, PLATFORM_ADMIN, 200, ",
    "GET,   /api/v1/admin/audit-logs, ORG_MANAGER,    403, IDENTITY_PLATFORM_STAFF_REQUIRED",
  })
  void eachRoleReachesOnlyItsApis(
      HttpMethod method, String path, String role, int expectedStatus, String expectedCode)
      throws Exception {
    ResponseEntity<String> response = call(method, path, accountOf(role), null);

    assertThat(response.getStatusCode().value()).as(response.getBody()).isEqualTo(expectedStatus);
    if (expectedCode != null) {
      assertThat(errorCode(response)).isEqualTo(expectedCode);
    }
  }

  @Test
  @DisplayName("Header vai trò giả mạo không mở được khu vực admin: Identity đọc vai trò từ DB")
  void spoofedRoleHeader_doesNotGrantAdminAccess() throws Exception {
    ResponseEntity<String> response =
        call(HttpMethod.GET, "/api/v1/admin/organizer-applications", buyer, "PLATFORM_ADMIN");

    assertThat(response.getStatusCode().value()).isEqualTo(403);
    assertThat(errorCode(response)).isEqualTo("IDENTITY_PLATFORM_STAFF_REQUIRED");
  }

  @Test
  @DisplayName("Không có danh tính từ Gateway: Identity từ chối 401")
  void missingIdentity_isUnauthorized() {
    ResponseEntity<String> response =
        call(HttpMethod.GET, "/api/v1/admin/organizer-applications", null, null);

    assertThat(response.getStatusCode().value()).isEqualTo(401);
  }

  private ResponseEntity<String> call(HttpMethod method, String path, UUID accountId, String role) {
    HttpHeaders headers = new HttpHeaders();
    headers.setContentType(MediaType.APPLICATION_JSON);
    if (accountId != null) {
      headers.set(USER_ID, accountId.toString());
    }
    if (role != null) {
      headers.set(USER_ROLE, role);
    }
    String body = method == HttpMethod.PATCH ? "{\"description\":\"Mo ta cap nhat\"}" : null;
    return rest.exchange(path, method, new HttpEntity<>(body, headers), String.class);
  }

  private UUID accountOf(String role) {
    return switch (role) {
      case "REPRESENTATIVE" -> representative;
      case "ORG_MANAGER" -> manager;
      case "EVENT_MANAGER" -> eventManager;
      case "CHECKIN_STAFF" -> checkinStaff;
      case "PLATFORM_ADMIN" -> platformAdmin;
      case "BUYER" -> buyer;
      default -> throw new IllegalArgumentException(role);
    };
  }

  private String errorCode(ResponseEntity<String> response) throws Exception {
    JsonNode body = objectMapper.readTree(response.getBody());
    JsonNode code = body.has("code") ? body.get("code") : body.path("errorCode");
    return code.asText();
  }
}
