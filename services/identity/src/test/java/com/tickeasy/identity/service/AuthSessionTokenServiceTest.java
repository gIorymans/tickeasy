package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.identity.config.JwtTokenProvider;
import com.tickeasy.identity.model.dto.response.AuthSessionResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.PlatformStaffRole;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.impl.AuthSessionTokenServiceImpl;
import java.lang.reflect.Proxy;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class AuthSessionTokenServiceTest {

  private static class FakeRedisService extends RedisService {
    final Map<String, Object> storage = new HashMap<>();
    final Map<String, Set<Object>> sets = new HashMap<>();

    FakeRedisService() {
      super(null);
    }

    @Override
    public void setWithTTL(String key, Object value, long timeout, TimeUnit unit) {
      storage.put(key, value);
    }

    @Override
    public Long sAdd(String key, Object... values) {
      sets.computeIfAbsent(key, k -> new HashSet<>()).addAll(List.of(values));
      return (long) values.length;
    }

    @Override
    public Boolean expire(String key, long timeout, TimeUnit unit) {
      return true;
    }
  }

  private static class FakeJwtTokenProvider extends JwtTokenProvider {
    @Override
    public long getJwtExpirationMs() {
      return 900_000L;
    }

    @Override
    public long getRefreshExpirationMs() {
      return 604_800_000L;
    }

    @Override
    public String generateAccessToken(
        UUID userId, String email, String primaryRole, List<String> roles, UUID orgId, String jti) {
      return "jwt." + userId + "." + primaryRole + "." + jti;
    }
  }

  private FakeRedisService redisService;
  private FakeJwtTokenProvider jwtTokenProvider;
  private List<PlatformStaffRole> staffRoles = Collections.emptyList();
  private List<OrganizationMembership> memberships = Collections.emptyList();
  private final Map<UUID, Role> rolesById = new HashMap<>();
  private AuthSessionTokenServiceImpl tokenService;

  @BeforeEach
  void setUp() {
    redisService = new FakeRedisService();
    jwtTokenProvider = new FakeJwtTokenProvider();
    staffRoles = Collections.emptyList();
    memberships = Collections.emptyList();
    rolesById.clear();

    PlatformStaffRoleRepository platformStaffRoleRepository =
        (PlatformStaffRoleRepository)
            Proxy.newProxyInstance(
                PlatformStaffRoleRepository.class.getClassLoader(),
                new Class<?>[] {PlatformStaffRoleRepository.class},
                (proxy, method, args) -> {
                  if ("findByIdAccountId".equals(method.getName())) {
                    return staffRoles;
                  }
                  return Collections.emptyList();
                });

    OrganizationMembershipRepository organizationMembershipRepository =
        (OrganizationMembershipRepository)
            Proxy.newProxyInstance(
                OrganizationMembershipRepository.class.getClassLoader(),
                new Class<?>[] {OrganizationMembershipRepository.class},
                (proxy, method, args) -> {
                  if ("findByAccountId".equals(method.getName())) {
                    return memberships;
                  }
                  return Collections.emptyList();
                });

    RoleRepository roleRepository =
        (RoleRepository)
            Proxy.newProxyInstance(
                RoleRepository.class.getClassLoader(),
                new Class<?>[] {RoleRepository.class},
                (proxy, method, args) -> {
                  if ("findById".equals(method.getName())) {
                    UUID id = (UUID) args[0];
                    return Optional.ofNullable(rolesById.get(id));
                  }
                  return Optional.empty();
                });

    tokenService =
        new AuthSessionTokenServiceImpl(
            jwtTokenProvider,
            redisService,
            new ObjectMapper(),
            platformStaffRoleRepository,
            organizationMembershipRepository,
            roleRepository);
  }

  @Test
  void createSession_customerOnly_returnsExpectedSession() {
    UUID accountId = UUID.randomUUID();
    Account account =
        Account.builder().email("customer@tickeasy.vn").displayName("Customer").build();
    account.setId(accountId);

    AuthSessionResponse session = tokenService.createSession(account);

    assertThat(session.getAccessToken()).contains(accountId.toString());
    assertThat(session.getRefreshToken()).isNotNull();
    assertThat(session.getTokenType()).isEqualTo("Bearer");
    assertThat(session.getExpiresIn()).isEqualTo(900L);
    assertThat(session.getAccount().getId()).isEqualTo(accountId);
    assertThat(session.getAccount().getEmail()).isEqualTo("customer@tickeasy.vn");
    assertThat(session.getAccount().getRoles()).containsExactly("CUSTOMER");
    assertThat(session.getAccount().getOrganizationId()).isNull();

    // Verify Redis storage
    assertThat(redisService.storage).hasSize(1);
    assertThat(redisService.sets).containsKey("identity:auth:user-rts:" + accountId);
  }

  @Test
  void createSession_orgManager_includesOrgRoleAndOrgId() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();

    Account account = Account.builder().email("manager@tickeasy.vn").displayName("Manager").build();
    account.setId(accountId);

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .accountId(accountId)
            .orgId(orgId)
            .roleId(roleId)
            .status(MembershipStatus.ACTIVE)
            .build();
    memberships = List.of(membership);

    Role role = Role.builder().code("ORG_MANAGER").name("Organization Manager").build();
    rolesById.put(roleId, role);

    AuthSessionResponse session = tokenService.createSession(account);

    assertThat(session.getAccount().getRoles()).contains("CUSTOMER", "ORG_MANAGER");
    assertThat(session.getAccount().getOrganizationId()).isEqualTo(orgId);
    assertThat(session.getAccessToken()).contains("ORG_MANAGER");
  }

  @Test
  void createSession_platformStaff_includesPlatformAdminRole() {
    UUID accountId = UUID.randomUUID();
    Account account = Account.builder().email("admin@tickeasy.vn").displayName("Admin").build();
    account.setId(accountId);

    PlatformStaffRole.PlatformStaffRoleId staffRoleId =
        new PlatformStaffRole.PlatformStaffRoleId(accountId, UUID.randomUUID());
    PlatformStaffRole staffRole = PlatformStaffRole.builder().id(staffRoleId).build();
    staffRoles = List.of(staffRole);

    AuthSessionResponse session = tokenService.createSession(account);

    assertThat(session.getAccount().getRoles()).contains("CUSTOMER", "PLATFORM_ADMIN");
    assertThat(session.getAccessToken()).contains("PLATFORM_ADMIN");
  }
}
