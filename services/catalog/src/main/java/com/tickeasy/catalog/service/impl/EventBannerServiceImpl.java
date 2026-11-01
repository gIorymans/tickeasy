package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.model.dto.event.EventBannerResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.service.EventBannerService;
import com.tickeasy.catalog.service.support.BannerImageValidator;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.EventBannerStorage;
import com.tickeasy.catalog.service.support.EventEditPolicy;
import com.tickeasy.catalog.service.support.GuardedEventWriter;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/** Validates, stores and publishes event banners. */
@Service
@RequiredArgsConstructor
public class EventBannerServiceImpl implements EventBannerService {
  private final EventAccessLoader loader;
  private final EventEditPolicy policy;
  private final BannerImageValidator validator;
  private final EventBannerStorage storage;
  private final GuardedEventWriter writer;

  @Override
  public EventBannerResponse replace(
      UUID organizationId, UUID actorId, UUID eventId, MultipartFile file) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireContentEditable(event);
    String format = validator.validate(file);
    String bannerUrl = storage.store(event.getId(), file, format);
    writer.updateBanner(event, bannerUrl);
    return new EventBannerResponse(bannerUrl);
  }
}
