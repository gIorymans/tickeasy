package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.EventBannerResponse;
import java.util.UUID;
import org.springframework.web.multipart.MultipartFile;

/** Banner image of an event of the caller's organization. */
public interface EventBannerService {
  /**
   * Stores a PNG or JPEG banner and makes it the event's banner. Uploading and updating the event
   * are not atomic: a failed or ambiguous update can leave an unused object for lifecycle cleanup.
   *
   * @throws com.tickeasy.common.exception.ForbiddenException if the actor may not write the event
   * @throws com.tickeasy.catalog.exception.EventException if the event is missing, its state does
   *     not allow edits, the file is unacceptable, storage is unavailable, or the event changed
   *     concurrently
   */
  EventBannerResponse replace(UUID organizationId, UUID actorId, UUID eventId, MultipartFile file);
}
