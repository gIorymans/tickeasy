package com.tickeasy.identity.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ForbiddenException;
import com.tickeasy.common.outbox.OutboxWriter;
import com.tickeasy.common.redis.service.RedisService;
import com.tickeasy.common.storage.ObjectStorageService;
import com.tickeasy.identity.grpc.OrganizationConstraintGrpcAdapter;
import com.tickeasy.identity.model.dto.request.CreateOrganizationChangeRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizationClosureRequest;
import com.tickeasy.identity.model.dto.request.CreateOrganizationInvitationRequest;
import com.tickeasy.identity.model.dto.request.CreateRepresentativeTransferRequest;
import com.tickeasy.identity.model.dto.request.UpdateOrganizationMemberRoleRequest;
import com.tickeasy.identity.model.dto.request.UpdateOrganizationProfileRequest;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.model.enums.RoleScope;
import com.tickeasy.identity.model.mapper.OrganizationMapper;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.EventStaffAssignmentRepository;
import com.tickeasy.identity.repository.OrganizationChangeRequestRepository;
import com.tickeasy.identity.repository.OrganizationInvitationRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.OrganizationRepository;
import com.tickeasy.identity.repository.PlatformStaffRoleRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.security.AesGcmEncryptionService;
import com.tickeasy.identity.service.impl.OrganizationInvitationServiceImpl;
import com.tickeasy.identity.service.impl.OrganizationMemberServiceImpl;
import com.tickeasy.identity.service.impl.OrganizationServiceImpl;
import com.tickeasy.identity.storage.AvatarStorage;
import com.tickeasy.identity.storage.OrganizationDocumentStorage;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/**
 * NFR06 role matrix of account-authorization-business.md 6.2 and 6.3, for the rows Identity
 * enforces (organization and staff). Each case calls the real service as one organization role and
 * checks only the authorization gate: DENIED means the call stopped with 403 Forbidden or
 * ORG_REPRESENTATIVE_REQUIRED; ALLOWED means it passed the gate (it may still fail later on data
 * the mocks do not provide, which is not an authorization outcome). The happy paths themselves are
 * covered by {@link OrganizationServiceTest}.
 */
class OrganizationPermissionMatrixTest {

  private enum Caller {
    REPRESENTATIVE,
    ORG_MANAGER,
    EVENT_MANAGER,
    CHECKIN_STAFF
  }

  private enum Outcome {
    ALLOWED,
    DENIED
  }

  private final UUID orgId = UUID.randomUUID();
  private final UUID callerAccountId = UUID.randomUUID();
  private final Role managerRole = role("ORG_MANAGER");
  private final Role eventManagerRole = role("EVENT_MANAGER");
  private final Role checkinRole = role("CHECKIN_STAFF");

  private OrganizationMembershipRepository membershipRepository;
  private RoleRepository roleRepository;

  private OrganizationService organizationService;
  private OrganizationMemberService memberService;
  private OrganizationInvitationService invitationService;

  /** Other members of the caller's organization, used as targets of staff actions. */
  private OrganizationMembership otherManager;

  private OrganizationMembership eventManager;
  private OrganizationMembership checkinStaff;

  @BeforeEach
  void setUp() {
    membershipRepository = mock(OrganizationMembershipRepository.class);
    roleRepository = mock(RoleRepository.class);
    OrganizationRepository organizationRepository = mock(OrganizationRepository.class);
    AccountRepository accountRepository = mock(AccountRepository.class);
    PlatformStaffRoleRepository platformStaffRoleRepository =
        mock(PlatformStaffRoleRepository.class);

    for (Role role : List.of(managerRole, eventManagerRole, checkinRole)) {
      lenient().when(roleRepository.findById(role.getId())).thenReturn(Optional.of(role));
      lenient().when(roleRepository.findByCode(role.getCode())).thenReturn(Optional.of(role));
    }

    otherManager = membership(UUID.randomUUID(), managerRole, false);
    eventManager = membership(UUID.randomUUID(), eventManagerRole, false);
    checkinStaff = membership(UUID.randomUUID(), checkinRole, false);
    for (OrganizationMembership target : List.of(otherManager, eventManager, checkinStaff)) {
      lenient()
          .when(membershipRepository.findByIdForUpdate(target.getId()))
          .thenReturn(Optional.of(target));
    }

    organizationService =
        new OrganizationServiceImpl(
            membershipRepository,
            organizationRepository,
            mock(OrganizationChangeRequestRepository.class),
            roleRepository,
            platformStaffRoleRepository,
            accountRepository,
            mock(OrganizationMapper.class),
            mock(ObjectStorageService.class),
            mock(AvatarStorage.class),
            mock(OrganizationDocumentStorage.class),
            mock(AesGcmEncryptionService.class),
            mock(StepUpVerificationService.class),
            mock(RedisService.class),
            mock(OtpSender.class),
            new ObjectMapper(),
            mock(OrganizationConstraintGrpcAdapter.class));
    memberService =
        new OrganizationMemberServiceImpl(
            membershipRepository,
            roleRepository,
            accountRepository,
            mock(EventStaffAssignmentRepository.class),
            mock(OrganizationMapper.class),
            mock(AvatarStorage.class));
    invitationService =
        new OrganizationInvitationServiceImpl(
            mock(OrganizationInvitationRepository.class),
            membershipRepository,
            organizationRepository,
            roleRepository,
            accountRepository,
            platformStaffRoleRepository,
            mock(OutboxWriter.class));
  }

  @ParameterizedTest(name = "{0} as {1} -> {2}")
  @CsvSource({
    // Tổ chức: xem tên, logo, danh sách sự kiện is open to every member (not gated here).
    // Tổ chức: sửa thông tin hiển thị
    "UPDATE_DISPLAY_INFO, REPRESENTATIVE, ALLOWED",
    "UPDATE_DISPLAY_INFO, ORG_MANAGER,    ALLOWED",
    "UPDATE_DISPLAY_INFO, EVENT_MANAGER,  DENIED",
    "UPDATE_DISPLAY_INFO, CHECKIN_STAFF,  DENIED",
    // Tổ chức: xem pháp lý và tài khoản nhận tiền
    "VIEW_LEGAL_PROFILE, REPRESENTATIVE, ALLOWED",
    "VIEW_LEGAL_PROFILE, ORG_MANAGER,    ALLOWED",
    "VIEW_LEGAL_PROFILE, EVENT_MANAGER,  DENIED",
    "VIEW_LEGAL_PROFILE, CHECKIN_STAFF,  DENIED",
    // Tổ chức: yêu cầu đổi pháp lý / tài khoản nhận tiền (Người đại diện)
    "REQUEST_LEGAL_CHANGE, REPRESENTATIVE, ALLOWED",
    "REQUEST_LEGAL_CHANGE, ORG_MANAGER,    DENIED",
    "REQUEST_LEGAL_CHANGE, EVENT_MANAGER,  DENIED",
    "REQUEST_LEGAL_CHANGE, CHECKIN_STAFF,  DENIED",
    // Nhân sự: xem danh sách thành viên
    "VIEW_MEMBERS, REPRESENTATIVE, ALLOWED",
    "VIEW_MEMBERS, ORG_MANAGER,    ALLOWED",
    "VIEW_MEMBERS, EVENT_MANAGER,  ALLOWED",
    "VIEW_MEMBERS, CHECKIN_STAFF,  DENIED",
    // Nhân sự: mời, đổi vai trò, gỡ nhân viên
    "INVITE_STAFF, REPRESENTATIVE, ALLOWED",
    "INVITE_STAFF, ORG_MANAGER,    ALLOWED",
    "INVITE_STAFF, EVENT_MANAGER,  DENIED",
    "INVITE_STAFF, CHECKIN_STAFF,  DENIED",
    "CHANGE_STAFF_ROLE, REPRESENTATIVE, ALLOWED",
    "CHANGE_STAFF_ROLE, ORG_MANAGER,    ALLOWED",
    "CHANGE_STAFF_ROLE, EVENT_MANAGER,  DENIED",
    "CHANGE_STAFF_ROLE, CHECKIN_STAFF,  DENIED",
    "REMOVE_STAFF, REPRESENTATIVE, ALLOWED",
    "REMOVE_STAFF, ORG_MANAGER,    ALLOWED",
    "REMOVE_STAFF, EVENT_MANAGER,  DENIED",
    "REMOVE_STAFF, CHECKIN_STAFF,  DENIED",
    // Nhân sự: hạ vai trò / gỡ Quản lý tổ chức (Người đại diện)
    "DEMOTE_MANAGER, REPRESENTATIVE, ALLOWED",
    "DEMOTE_MANAGER, ORG_MANAGER,    DENIED",
    "DEMOTE_MANAGER, EVENT_MANAGER,  DENIED",
    "DEMOTE_MANAGER, CHECKIN_STAFF,  DENIED",
    "REMOVE_MANAGER, REPRESENTATIVE, ALLOWED",
    "REMOVE_MANAGER, ORG_MANAGER,    DENIED",
    "REMOVE_MANAGER, EVENT_MANAGER,  DENIED",
    "REMOVE_MANAGER, CHECKIN_STAFF,  DENIED",
    // Quyền riêng của Người đại diện (6.3): chuyển tư cách, yêu cầu đóng tổ chức
    "TRANSFER_REPRESENTATIVE, REPRESENTATIVE, ALLOWED",
    "TRANSFER_REPRESENTATIVE, ORG_MANAGER,    DENIED",
    "TRANSFER_REPRESENTATIVE, EVENT_MANAGER,  DENIED",
    "TRANSFER_REPRESENTATIVE, CHECKIN_STAFF,  DENIED",
    "REQUEST_CLOSURE, REPRESENTATIVE, ALLOWED",
    "REQUEST_CLOSURE, ORG_MANAGER,    DENIED",
    "REQUEST_CLOSURE, EVENT_MANAGER,  DENIED",
    "REQUEST_CLOSURE, CHECKIN_STAFF,  DENIED",
  })
  void roleMatrix(String action, Caller caller, Outcome expected) {
    actAs(caller);

    Outcome actual = attempt(() -> perform(action));

    assertThat(actual).as("%s as %s", action, caller).isEqualTo(expected);
  }

  private void perform(String action) {
    switch (action) {
      case "UPDATE_DISPLAY_INFO" ->
          organizationService.updateCurrentOrganization(
              callerAccountId, new UpdateOrganizationProfileRequest());
      case "VIEW_LEGAL_PROFILE" -> organizationService.getLegalProfile(callerAccountId);
      case "REQUEST_LEGAL_CHANGE" ->
          organizationService.createChangeRequest(
              callerAccountId,
              new CreateOrganizationChangeRequest(
                  "token", null, null, null, null, null, null, null, null, null, null, null, null,
                  null, null, "reason"));
      case "VIEW_MEMBERS" -> memberService.listMembers(callerAccountId);
      case "INVITE_STAFF" ->
          invitationService.createInvitation(
              callerAccountId,
              new CreateOrganizationInvitationRequest("new-staff@example.com", "CHECKIN_STAFF"));
      case "CHANGE_STAFF_ROLE" ->
          memberService.changeMemberRole(
              callerAccountId,
              eventManager.getId(),
              new UpdateOrganizationMemberRoleRequest("CHECKIN_STAFF"));
      case "REMOVE_STAFF" -> memberService.removeMember(callerAccountId, checkinStaff.getId());
      case "DEMOTE_MANAGER" ->
          memberService.changeMemberRole(
              callerAccountId,
              otherManager.getId(),
              new UpdateOrganizationMemberRoleRequest("EVENT_MANAGER"));
      case "REMOVE_MANAGER" -> memberService.removeMember(callerAccountId, otherManager.getId());
      case "TRANSFER_REPRESENTATIVE" ->
          organizationService.initiateRepresentativeTransfer(
              callerAccountId,
              new CreateRepresentativeTransferRequest(
                  "token", otherManager.getId(), otherManager.getAccountId(), Map.of()));
      case "REQUEST_CLOSURE" ->
          organizationService.createClosureRequest(
              callerAccountId, new CreateOrganizationClosureRequest("closing"));
      default -> throw new IllegalArgumentException("Unknown action " + action);
    }
  }

  /** Only refusals of the authorization gate count as DENIED. */
  private Outcome attempt(Runnable call) {
    try {
      call.run();
      return Outcome.ALLOWED;
    } catch (ForbiddenException exception) {
      return Outcome.DENIED;
    } catch (BusinessException exception) {
      ErrorCode code = exception.getErrorCode();
      if (code == ErrorCode.ORG_REPRESENTATIVE_REQUIRED || code == ErrorCode.FORBIDDEN) {
        return Outcome.DENIED;
      }
      return Outcome.ALLOWED;
    } catch (RuntimeException exception) {
      // Data the mocks leave out; the gate already let the call through.
      return Outcome.ALLOWED;
    }
  }

  private void actAs(Caller caller) {
    OrganizationMembership membership =
        switch (caller) {
          case REPRESENTATIVE -> membership(callerAccountId, managerRole, true);
          case ORG_MANAGER -> membership(callerAccountId, managerRole, false);
          case EVENT_MANAGER -> membership(callerAccountId, eventManagerRole, false);
          case CHECKIN_STAFF -> membership(callerAccountId, checkinRole, false);
        };
    lenient()
        .when(
            membershipRepository.findFirstByAccountIdAndStatus(
                callerAccountId, MembershipStatus.ACTIVE))
        .thenReturn(Optional.of(membership));
    lenient().when(membershipRepository.findByOrgId(orgId)).thenReturn(List.of(membership));
    lenient().when(membershipRepository.save(any())).thenAnswer(call -> call.getArgument(0));
  }

  private OrganizationMembership membership(UUID accountId, Role role, boolean representative) {
    return OrganizationMembership.builder()
        .id(UUID.randomUUID())
        .orgId(orgId)
        .accountId(accountId)
        .roleId(role.getId())
        .isRepresentative(representative)
        .status(MembershipStatus.ACTIVE)
        .build();
  }

  private static Role role(String code) {
    return Role.builder()
        .id(UUID.randomUUID())
        .code(code)
        .name(code)
        .scope(RoleScope.ORGANIZATION)
        .build();
  }
}
