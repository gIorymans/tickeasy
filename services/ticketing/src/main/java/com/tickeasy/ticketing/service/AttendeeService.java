package com.tickeasy.ticketing.service;

import com.tickeasy.ticketing.model.dto.AttendeePageResponse;
import com.tickeasy.ticketing.model.dto.ListAttendeesRequest;
import java.util.UUID;

public interface AttendeeService {

  AttendeePageResponse listAttendees(
      UUID organizationId, UUID accountId, UUID eventId, ListAttendeesRequest request);
}
