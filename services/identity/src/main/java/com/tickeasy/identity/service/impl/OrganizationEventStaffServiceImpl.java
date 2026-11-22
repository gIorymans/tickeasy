package com.tickeasy.identity.service.impl;

import com.tickeasy.common.exception.BusinessException;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.exception.ForbiddenException;
import com.tickeasy.common.exception.ResourceNotFoundException;
import com.tickeasy.identity.model.dto.request.AssignEventStaffRequest;
import com.tickeasy.identity.model.dto.response.EventStaffResponse;
import com.tickeasy.identity.model.dto.response.RemoveEventStaffResponse;
import com.tickeasy.identity.model.entity.Account;
import com.tickeasy.identity.model.entity.EventStaffAssignment;
import com.tickeasy.identity.model.entity.OrganizationMembership;
import com.tickeasy.identity.model.entity.Role;
import com.tickeasy.identity.model.enums.MembershipStatus;
import com.tickeasy.identity.repository.AccountRepository;
import com.tickeasy.identity.repository.EventStaffAssignmentRepository;
import com.tickeasy.identity.repository.OrganizationMembershipRepository;
import com.tickeasy.identity.repository.RoleRepository;
import com.tickeasy.identity.service.OrganizationEventStaffService;
import com.tickeasy.identity.storage.AvatarStorage;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Rules of account-authorization-business.md 5.3: managers assign anyone to any event, an event
 * manager assigns only check-in staff to events assigned to them. Catalog owns events, so the event
 * id is not verified here; assignments are always limited to members of the caller's organization.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class OrganizationEventStaffServiceImpl implements OrganizationEventStaffService {

  private static final String ORG_MANAGER = "ORG_MANAGER";
  private static final String EVENT_MANAGER = "EVENT_MANAGER";
  private static final String CHECKIN_STAFF = "CHECKIN_STAFF";

  private final OrganizationMembershipRepository membershipRepository;
  private final RoleRepository roleRepository;
  private final AccountRepository accountRepository;
  private final EventStaffAssignmentRepository assignmentRepository;
  private final AvatarStorage avatarStorage;

  @Override
  @Transactional(readOnly = true)
  public List<EventStaffResponse> listEventStaff(UUID accountId, UUID eventId) {
    OrganizationMembership caller = getActiveMembership(accountId);
    String callerRole = getRole(caller.getRoleId()).getCode();
    if (CHECKIN_STAFF.equals(callerRole)) {
      throw new ForbiddenException("Check-in staff cannot view event staff");
    }
    requireEventScope(caller, callerRole, eventId);

    List<EventStaffAssignment> assignments = assignmentRepository.findByIdEventId(eventId);
    Set<UUID> membershipIds = new HashSet<>();
    for (EventStaffAssignment assignment : assignments) {
      membershipIds.add(assignment.getId().getMembershipId());
    }
    Map<UUID, OrganizationMembership> membershipsById = new HashMap<>();
    for (OrganizationMembership membership : membershipRepository.findAllById(membershipIds)) {
      boolean sameOrganization = caller.getOrgId().equals(membership.getOrgId());
      if (sameOrganization && membership.getStatus() == MembershipStatus.ACTIVE) {
        membershipsById.put(membership.getId(), membership);
      }
    }

    List<EventStaffAssignment> visible = new ArrayList<>();
    for (EventStaffAssignment assignment : assignments) {
      if (membershipsById.containsKey(assignment.getId().getMembershipId())) {
        visible.add(assignment);
      }
    }
    visible.sort(Comparator.comparing(EventStaffAssignment::getAssignedAt));

    List<EventStaffResponse> responses = new ArrayList<>();
    for (EventStaffAssignment assignment : visible) {
      OrganizationMembership member = membershipsById.get(assignment.getId().getMembershipId());
      responses.add(toResponse(assignment, member));
    }
    return responses;
  }

  @Override
  @Transactional
  public EventStaffResponse assignStaff(
      UUID accountId, UUID eventId, AssignEventStaffRequest request) {
    OrganizationMembership caller = getActiveMembership(accountId);
    String callerRole = getRole(caller.getRoleId()).getCode();
    requireCanManageStaff(callerRole);
    requireEventScope(caller, callerRole, eventId);

    OrganizationMembership target =
        membershipRepository
            .findByIdForUpdate(request.memberId())
            .orElseThrow(() -> new BusinessException(ErrorCode.ORG_MEMBER_NOT_FOUND));
    boolean sameOrganization = caller.getOrgId().equals(target.getOrgId());
    if (!sameOrganization || target.getStatus() != MembershipStatus.ACTIVE) {
      throw new BusinessException(ErrorCode.ORG_MEMBER_NOT_FOUND);
    }

    String targetRole = getRole(target.getRoleId()).getCode();
    if (ORG_MANAGER.equals(targetRole)) {
      throw new BusinessException(ErrorCode.ORG_EVENT_STAFF_ROLE_NOT_ASSIGNABLE);
    }
    if (EVENT_MANAGER.equals(callerRole) && !CHECKIN_STAFF.equals(targetRole)) {
      throw new BusinessException(ErrorCode.ORG_EVENT_STAFF_ASSIGN_FORBIDDEN);
    }

    EventStaffAssignment.EventStaffAssignmentId id =
        new EventStaffAssignment.EventStaffAssignmentId(target.getId(), eventId);
    if (assignmentRepository.existsById(id)) {
      throw new BusinessException(ErrorCode.ORG_EVENT_STAFF_ALREADY_ASSIGNED);
    }
    EventStaffAssignment assignment =
        EventStaffAssignment.builder()
            .id(id)
            .assignedBy(accountId)
            .assignedAt(Instant.now())
            .build();
    assignmentRepository.save(assignment);
    log.info(
        "Membership {} assigned to event {} by account {}", target.getId(), eventId, accountId);
    return toResponse(assignment, target);
  }

  @Override
  @Transactional
  public RemoveEventStaffResponse removeStaff(UUID accountId, UUID eventId, UUID memberId) {
    OrganizationMembership caller = getActiveMembership(accountId);
    String callerRole = getRole(caller.getRoleId()).getCode();
    requireCanManageStaff(callerRole);
    requireEventScope(caller, callerRole, eventId);

    EventStaffAssignment.EventStaffAssignmentId id =
        new EventStaffAssignment.EventStaffAssignmentId(memberId, eventId);
    EventStaffAssignment assignment =
        assignmentRepository
            .findById(id)
            .orElseThrow(() -> new BusinessException(ErrorCode.ORG_EVENT_STAFF_NOT_FOUND));
    OrganizationMembership target =
        membershipRepository
            .findById(memberId)
            .filter(member -> caller.getOrgId().equals(member.getOrgId()))
            .orElseThrow(() -> new BusinessException(ErrorCode.ORG_EVENT_STAFF_NOT_FOUND));

    if (EVENT_MANAGER.equals(callerRole)
        && !CHECKIN_STAFF.equals(getRole(target.getRoleId()).getCode())) {
      throw new BusinessException(ErrorCode.ORG_EVENT_STAFF_ASSIGN_FORBIDDEN);
    }

    assignmentRepository.delete(assignment);
    log.info("Membership {} removed from event {} by account {}", memberId, eventId, accountId);
    return new RemoveEventStaffResponse(memberId, eventId, true);
  }

  private OrganizationMembership getActiveMembership(UUID accountId) {
    return membershipRepository
        .findFirstByAccountIdAndStatus(accountId, MembershipStatus.ACTIVE)
        .orElseThrow(() -> new BusinessException(ErrorCode.ORG_NOT_MEMBER));
  }

  private void requireCanManageStaff(String callerRole) {
    if (!ORG_MANAGER.equals(callerRole) && !EVENT_MANAGER.equals(callerRole)) {
      throw new BusinessException(ErrorCode.ORG_EVENT_STAFF_ASSIGN_FORBIDDEN);
    }
  }

  /** An event manager only reaches events assigned to them; an organization manager reaches all. */
  private void requireEventScope(OrganizationMembership caller, String callerRole, UUID eventId) {
    if (!EVENT_MANAGER.equals(callerRole)) {
      return;
    }
    EventStaffAssignment.EventStaffAssignmentId id =
        new EventStaffAssignment.EventStaffAssignmentId(caller.getId(), eventId);
    if (!assignmentRepository.existsById(id)) {
      throw new BusinessException(ErrorCode.ORG_EVENT_STAFF_ASSIGN_FORBIDDEN);
    }
  }

  private EventStaffResponse toResponse(
      EventStaffAssignment assignment, OrganizationMembership member) {
    Account account =
        accountRepository
            .findById(member.getAccountId())
            .orElseThrow(() -> new ResourceNotFoundException("Member account not found"));
    Role role = getRole(member.getRoleId());
    String avatarUrl = avatarStorage.createDownloadUrl(account.getAvatarKey());
    return new EventStaffResponse(
        member.getId(),
        account.getId(),
        assignment.getId().getEventId(),
        account.getFullName(),
        account.getEmail(),
        avatarUrl,
        role.getCode(),
        assignment.getAssignedAt(),
        assignment.getAssignedBy());
  }

  private Role getRole(UUID roleId) {
    return roleRepository
        .findById(roleId)
        .orElseThrow(() -> new ResourceNotFoundException("Membership role not found"));
  }
}
