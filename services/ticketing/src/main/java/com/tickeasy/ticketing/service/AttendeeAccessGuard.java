package com.tickeasy.ticketing.service;

import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.ticketing.exception.TicketException;
import com.tickeasy.ticketing.grpc.CheckinEventCatalogPort;
import com.tickeasy.ticketing.grpc.OrganizationAccessPort;
import com.tickeasy.ticketing.model.dto.CheckinEventSessionsInfo;
import com.tickeasy.ticketing.model.dto.OrganizationAccess;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

@Component
@RequiredArgsConstructor
public class AttendeeAccessGuard {

  private final OrganizationAccessPort organizationAccessPort;
  private final CheckinEventCatalogPort checkinEventCatalogPort;

  public void requireViewAccess(UUID organizationId, UUID accountId, UUID eventId) {
    OrganizationAccess access = organizationAccessPort.resolveAccess(organizationId, accountId);
    if (!access.canViewAttendees(eventId)) {
      throw new TicketException(ErrorCode.FORBIDDEN);
    }
    verifyEventBelongsToOrganization(organizationId, eventId);
  }

  public void requireExportAccess(UUID organizationId, UUID accountId, UUID eventId) {
    OrganizationAccess access = organizationAccessPort.resolveAccess(organizationId, accountId);
    if (!access.canExportAttendees(eventId)) {
      throw new TicketException(ErrorCode.FORBIDDEN);
    }
    verifyEventBelongsToOrganization(organizationId, eventId);
  }

  private void verifyEventBelongsToOrganization(UUID organizationId, UUID eventId) {
    CheckinEventSessionsInfo eventInfo =
        checkinEventCatalogPort
            .findSessionsByEvent(eventId)
            .orElseThrow(() -> new TicketException(ErrorCode.RESOURCE_NOT_FOUND));
    if (eventInfo.organizationId() == null || !eventInfo.organizationId().equals(organizationId)) {
      throw new TicketException(ErrorCode.FORBIDDEN);
    }
  }
}
