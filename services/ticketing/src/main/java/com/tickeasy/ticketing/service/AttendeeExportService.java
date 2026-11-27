package com.tickeasy.ticketing.service;

import com.tickeasy.ticketing.model.dto.AttendeeExportResponse;
import com.tickeasy.ticketing.model.dto.CreateAttendeeExportRequest;
import java.util.UUID;

public interface AttendeeExportService {

  AttendeeExportResponse createExport(
      UUID organizationId, UUID accountId, UUID eventId, CreateAttendeeExportRequest request);

  AttendeeExportResponse getExport(
      UUID organizationId, UUID accountId, UUID eventId, UUID exportId);
}
