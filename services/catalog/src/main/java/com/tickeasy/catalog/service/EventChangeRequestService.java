package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.AdminChangeRequestListQuery;
import com.tickeasy.catalog.model.dto.event.ApproveChangeRequest;
import com.tickeasy.catalog.model.dto.event.CreateEventChangeRequest;
import com.tickeasy.catalog.model.dto.event.EventChangeRequestResponse;
import com.tickeasy.catalog.model.dto.event.RejectChangeRequest;
import com.tickeasy.common.dto.PageResponse;
import java.util.List;
import java.util.UUID;

public interface EventChangeRequestService {

  EventChangeRequestResponse create(
      UUID organizationId, UUID actorId, UUID eventId, CreateEventChangeRequest request);

  List<EventChangeRequestResponse> listForOrganizer(
      UUID organizationId, UUID actorId, UUID eventId);

  EventChangeRequestResponse getDetailForOrganizer(
      UUID organizationId, UUID actorId, UUID eventId, String requestId);

  EventChangeRequestResponse cancel(
      UUID organizationId, UUID actorId, UUID eventId, String requestId);

  PageResponse<EventChangeRequestResponse> listForAdmin(
      UUID adminId, AdminChangeRequestListQuery query);

  EventChangeRequestResponse getDetailForAdmin(String requestId);

  EventChangeRequestResponse claim(UUID adminId, String requestId);

  EventChangeRequestResponse release(UUID adminId, String requestId);

  EventChangeRequestResponse approve(UUID adminId, String requestId, ApproveChangeRequest request);

  EventChangeRequestResponse reject(UUID adminId, String requestId, RejectChangeRequest request);
}
