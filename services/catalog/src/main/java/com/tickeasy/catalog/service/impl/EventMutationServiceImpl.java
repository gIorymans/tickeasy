package com.tickeasy.catalog.service.impl;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.EventResponse;
import com.tickeasy.catalog.model.dto.event.PatchEventRequest;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.mapper.EventMapper;
import com.tickeasy.catalog.repository.CategoryRepository;
import com.tickeasy.catalog.service.EventMutationService;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.EventEditPolicy;
import com.tickeasy.catalog.service.support.GuardedEventWriter;
import com.tickeasy.common.exception.ErrorCode;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.stereotype.Service;

/** Organization-scoped content commands; stale reads never overwrite concurrent changes. */
@Service
@RequiredArgsConstructor
public class EventMutationServiceImpl implements EventMutationService {
  private final EventAccessLoader loader;
  private final EventEditPolicy policy;
  private final GuardedEventWriter writer;
  private final CategoryRepository categories;
  private final EventMapper mapper;

  @Override
  public EventResponse patch(
      UUID organizationId, UUID actorId, UUID eventId, PatchEventRequest request) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireContentEditable(event);
    if (policy.isReviewed(event) && changesReviewedContent(request)) {
      throw new EventException(ErrorCode.CATALOG_EVENT_REVIEW_REQUIRED);
    }
    mapper.applyPatch(event, request, activeCategory(request.getCategoryId()));
    return mapper.toResponse(writer.updateContent(event));
  }

  @Override
  public void delete(UUID organizationId, UUID actorId, UUID eventId) {
    Event event = loader.load(organizationId, actorId, eventId, true);
    policy.requireDeletable(event);
    writer.softDelete(event);
  }

  /** Name, venue, category and rules are what the approver reviewed. */
  private boolean changesReviewedContent(PatchEventRequest request) {
    return request.getName() != null
        || request.getVenue() != null
        || request.getCategoryId() != null
        || request.getRules() != null;
  }

  private ObjectId activeCategory(String categoryId) {
    if (categoryId == null) {
      return null;
    }
    ObjectId id = new ObjectId(categoryId);
    categories
        .findById(id)
        .filter(Category::isActive)
        .orElseThrow(() -> new EventException(ErrorCode.CATALOG_CATEGORY_INVALID));
    return id;
  }
}
