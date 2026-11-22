package com.tickeasy.identity.service;

import com.tickeasy.identity.model.dto.request.AssignEventStaffRequest;
import com.tickeasy.identity.model.dto.response.EventStaffResponse;
import com.tickeasy.identity.model.dto.response.RemoveEventStaffResponse;
import java.util.List;
import java.util.UUID;

/** Assignment of organization members to events (account-authorization-business.md 5.3, 6.2). */
public interface OrganizationEventStaffService {

  List<EventStaffResponse> listEventStaff(UUID accountId, UUID eventId);

  EventStaffResponse assignStaff(UUID accountId, UUID eventId, AssignEventStaffRequest request);

  RemoveEventStaffResponse removeStaff(UUID accountId, UUID eventId, UUID memberId);
}
