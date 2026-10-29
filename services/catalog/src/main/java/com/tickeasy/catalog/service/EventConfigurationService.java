package com.tickeasy.catalog.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.model.dto.event.EventSessionResponse;
import java.util.List;
import org.springframework.web.multipart.MultipartFile;

/** Event schedule, seat snapshot and banner operations with stable Catalog business errors. */
public interface EventConfigurationService {
  /** Lists active sessions visible to the current organization member. */
  List<EventSessionResponse> list(String organizationId, String eventId);

  /** Adds a draft session and clones the selected template when one is configured. */
  EventSessionResponse create(String organizationId, String eventId, JsonNode body);

  /** Patches draft session times atomically; reviewed schedules require approval. */
  EventSessionResponse patch(
      String organizationId, String eventId, String sessionId, JsonNode body);

  /** Soft deletes a draft session while retaining its seat snapshot for audit. */
  void delete(String organizationId, String eventId, String sessionId);

  /** Selects a template and snapshots independent maps and seats for active sessions. */
  List<EventSessionResponse> seatMap(String organizationId, String eventId, JsonNode body);

  /** Uploads a validated banner and returns its stable URL after updating the event. */
  String banner(String organizationId, String eventId, MultipartFile file);
}
