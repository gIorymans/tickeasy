package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.identity.model.dto.response.CurrentMembershipResponse;
import com.tickeasy.identity.model.dto.response.LeaveMembershipResponse;
import com.tickeasy.identity.model.entity.Organization;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.entity.RolePermission;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.enums.OrganizationStatus;
import com.tickeasy.identity.model.enums.RoleScope;
import com.tickeasy.identity.model.mapper.OrganizationMapper;
import com.tickeasy.identity.model.mapper.OrganizationMapperImpl;
import com.tickeasy.identity.repository.EventStaffAssignmentRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.RolePermissionRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.impl.OrganizationMembershipServiceImpl;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class OrganizationMembershipServiceTest {

  private final Map<UUID, OrganizationMembership> membershipsById = new HashMap<>();
  private final Map<UUID, Organization> orgsById = new HashMap<>();
  private final Map<UUID, Role> rolesById = new HashMap<>();
  private final Map<UUID, List<RolePermission>> rolePermissionsByRoleId = new HashMap<>();
  private final List<UUID> deletedStaffAssignmentMembershipIds = new ArrayList<>();

  private OrganizationMembershipRepository membershipRepository;
  private OrganizationRepository organizationRepository;
  private RoleRepository roleRepository;
  private RolePermissionRepository rolePermissionRepository;
  private EventStaffAssignmentRepository eventStaffAssignmentRepository;

  private OrganizationMembershipService membershipService;

  @BeforeEach
  void setUp() {
    membershipsById.clear();
    orgsById.clear();
    rolesById.clear();
    rolePermissionsByRoleId.clear();
    deletedStaffAssignmentMembershipIds.clear();

    membershipRepository =
        (OrganizationMembershipRepository)
            Proxy.newProxyInstance(
                OrganizationMembershipRepository.class.getClassLoader(),
                new Class<?>[] {OrganizationMembershipRepository.class},
                (proxy, method, args) -> {
                  String name = method.getName();
                  if ("findFirstByAccountIdAndStatus".equals(name)) {
                    UUID accountId = (UUID) args[0];
                    MembershipStatus status = (MembershipStatus) args[1];
                    return membershipsById.values().stream()
                        .filter(m -> accountId.equals(m.getAccountId()) && status == m.getStatus())
                        .findFirst();
                  }
                  if ("save".equals(name)) {
                    OrganizationMembership m = (OrganizationMembership) args[0];
                    if (m.getId() == null) {
                      m.setId(UUID.randomUUID());
                    }
                    membershipsById.put(m.getId(), m);
                    return m;
                  }
                  return null;
                });

    organizationRepository =
        (OrganizationRepository)
            Proxy.newProxyInstance(
                OrganizationRepository.class.getClassLoader(),
                new Class<?>[] {OrganizationRepository.class},
                (proxy, method, args) -> {
                  if ("findById".equals(method.getName())) {
                    UUID id = (UUID) args[0];
                    return Optional.ofNullable(orgsById.get(id));
                  }
                  return null;
                });

    roleRepository =
        (RoleRepository)
            Proxy.newProxyInstance(
                RoleRepository.class.getClassLoader(),
                new Class<?>[] {RoleRepository.class},
                (proxy, method, args) -> {
                  if ("findById".equals(method.getName())) {
                    UUID id = (UUID) args[0];
                    return Optional.ofNullable(rolesById.get(id));
                  }
                  return null;
                });

    rolePermissionRepository =
        (RolePermissionRepository)
            Proxy.newProxyInstance(
                RolePermissionRepository.class.getClassLoader(),
                new Class<?>[] {RolePermissionRepository.class},
                (proxy, method, args) -> {
                  if ("findByIdRoleId".equals(method.getName())) {
                    UUID roleId = (UUID) args[0];
                    return rolePermissionsByRoleId.getOrDefault(roleId, List.of());
                  }
                  return null;
                });

    eventStaffAssignmentRepository =
        (EventStaffAssignmentRepository)
            Proxy.newProxyInstance(
                EventStaffAssignmentRepository.class.getClassLoader(),
                new Class<?>[] {EventStaffAssignmentRepository.class},
                (proxy, method, args) -> {
                  if ("deleteByMembershipId".equals(method.getName())) {
                    deletedStaffAssignmentMembershipIds.add((UUID) args[0]);
                    return null;
                  }
                  return null;
                });

    OrganizationMapper mapper = new OrganizationMapperImpl();
    membershipService =
        new OrganizationMembershipServiceImpl(
            membershipRepository,
            organizationRepository,
            roleRepository,
            rolePermissionRepository,
            eventStaffAssignmentRepository,
            mapper);
  }

  @Test
  void getCurrentMembership_validActiveMembership_returnsResponseWithPermissions() {
    UUID accountId = UUID.randomUUID();
    UUID orgId = UUID.randomUUID();
    UUID roleId = UUID.randomUUID();
    UUID membershipId = UUID.randomUUID();

    Organization org =
        Organization.builder()
            .displayName("ABC Entertainment")
            .status(OrganizationStatus.ACTIVE)
            .build();
    org.setId(orgId);
    orgsById.put(orgId, org);

    Role role =
        Role.builder()
            .id(roleId)
            .code("ORG_MANAGER")
            .name("Quản lý tổ chức")
            .scope(RoleScope.ORGANIZATION)
            .build();
    rolesById.put(roleId, role);

    RolePermission rp1 =
        RolePermission.builder()
            .id(new RolePermission.RolePermissionId(roleId, "ORG_VIEW"))
            .build();
    RolePermission rp2 =
        RolePermission.builder()
            .id(new RolePermission.RolePermissionId(roleId, "ORG_UPDATE"))
            .build();
    rolePermissionsByRoleId.put(roleId, List.of(rp1, rp2));

    Instant joinedAt = Instant.parse("2026-10-30T00:00:00Z");
    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(membershipId)
            .orgId(orgId)
            .accountId(accountId)
            .roleId(roleId)
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(joinedAt)
            .build();
    membershipsById.put(membershipId, membership);

    CurrentMembershipResponse response = membershipService.getCurrentMembership(accountId);

    assertThat(response.getMembershipId()).isEqualTo(membershipId);
    assertThat(response.getOrganizationId()).isEqualTo(orgId);
    assertThat(response.getOrganizationName()).isEqualTo("ABC Entertainment");
    assertThat(response.getOrganizationStatus()).isEqualTo("ACTIVE");
    assertThat(response.getRoleCode()).isEqualTo("ORG_MANAGER");
    assertThat(response.getRoleName()).isEqualTo("Quản lý tổ chức");
    assertThat(response.isRepresentative()).isTrue();
    assertThat(response.getPermissions()).containsExactly("ORG_UPDATE", "ORG_VIEW");
    assertThat(response.getJoinedAt()).isEqualTo(joinedAt);
  }

  @Test
  void getCurrentMembership_noActiveMembership_throwsResourceNotFoundException() {
    UUID accountId = UUID.randomUUID();

    assertThatThrownBy(() -> membershipService.getCurrentMembership(accountId))
        .isInstanceOf(ResourceNotFoundException.class)
        .hasMessage("Active organization membership not found");
  }

  @Test
  void leaveCurrentOrganization_representativeMember_throwsOrgRepresentativeCannotLeave() {
    UUID accountId = UUID.randomUUID();
    UUID membershipId = UUID.randomUUID();

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(membershipId)
            .orgId(UUID.randomUUID())
            .accountId(accountId)
            .roleId(UUID.randomUUID())
            .isRepresentative(true)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membershipId, membership);

    assertThatThrownBy(() -> membershipService.leaveCurrentOrganization(accountId))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_REPRESENTATIVE_CANNOT_LEAVE));
  }

  @Test
  void
      leaveCurrentOrganization_nonRepresentativeMember_updatesStatusToInactiveAndDeletesAssignments() {
    UUID accountId = UUID.randomUUID();
    UUID membershipId = UUID.randomUUID();

    OrganizationMembership membership =
        OrganizationMembership.builder()
            .id(membershipId)
            .orgId(UUID.randomUUID())
            .accountId(accountId)
            .roleId(UUID.randomUUID())
            .isRepresentative(false)
            .status(MembershipStatus.ACTIVE)
            .joinedAt(Instant.now())
            .build();
    membershipsById.put(membershipId, membership);

    LeaveMembershipResponse response = membershipService.leaveCurrentOrganization(accountId);

    assertThat(response.isLeft()).isTrue();
    assertThat(membership.getStatus()).isEqualTo(MembershipStatus.IN_ACTIVE);
    assertThat(membership.getLeftAt()).isNotNull();
    assertThat(deletedStaffAssignmentMembershipIds).containsExactly(membershipId);
  }

  @Test
  void leaveCurrentOrganization_notMember_throwsOrgNotMember() {
    UUID accountId = UUID.randomUUID();

    assertThatThrownBy(() -> membershipService.leaveCurrentOrganization(accountId))
        .isInstanceOf(BusinessException.class)
        .satisfies(
            ex ->
                assertThat(((BusinessException) ex).getErrorCode())
                    .isEqualTo(ErrorCode.ORG_NOT_MEMBER));
  }
}
