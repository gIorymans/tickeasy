package com.tickeasy.catalog.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.grpc.OrganizationEventAccessAdapter;
import com.tickeasy.catalog.grpc.OrganizationEventAccessAdapter.Access;
import com.tickeasy.catalog.model.dto.event.EventListResponse;
import com.tickeasy.catalog.model.dto.event.EventResponse;
import com.tickeasy.catalog.model.entity.Category;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.repository.CategoryRepository;
import com.tickeasy.catalog.service.EventService;
import com.tickeasy.common.context.UserContextHolder;
import com.tickeasy.common.exception.ErrorCode;
import java.text.Normalizer;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;

/** Organization-scoped content commands with atomic state and revision guards. */
@Service
@RequiredArgsConstructor
public class EventServiceImpl implements EventService {
  private static final Set<String> CONTENT =
      Set.of("name", "categoryId", "venue", "description", "rules", "faqs");
  private static final Set<Event.Status> EDITABLE =
      Set.of(
          Event.Status.DRAFT, Event.Status.REJECTED, Event.Status.APPROVED, Event.Status.PUBLISHED);
  private final MongoTemplate mongo;
  private final EventServiceSupport support;
  private final CategoryRepository categories;
  private final ObjectMapper json;
  private final OrganizationEventAccessAdapter access;

  /** Returns a bounded page of undeleted events; status is an optional exact enum filter. */
  @Override
  public EventListResponse list(String organizationId, int page, int pageSize, String status) {
    Criteria criteria = support.owned(organizationId);
    support.resolve(support.organization(organizationId));
    if (page < 0) throw new EventException(ErrorCode.INVALID_PAGE_INDEX);
    if (pageSize < 1 || pageSize > 100) throw new EventException(ErrorCode.INVALID_PAGE_SIZE);
    if (status != null) {
      try {
        criteria.and("status").is(Event.Status.valueOf(status));
      } catch (IllegalArgumentException exception) {
        throw new EventException(ErrorCode.CATALOG_EVENT_INPUT_INVALID);
      }
    }
    long total = mongo.count(Query.query(criteria), Event.class);
    long offset = (long) page * pageSize;
    List<com.tickeasy.catalog.model.dto.event.EventSummaryResponse> data =
        mongo
            .find(
                Query.query(criteria)
                    .with(Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("_id")))
                    .skip(offset)
                    .limit(pageSize),
                Event.class)
            .stream()
            .map(com.tickeasy.catalog.model.dto.event.EventSummaryResponse::from)
            .toList();
    return new EventListResponse(
        data, new EventListResponse.Meta(total, page, pageSize, offset + data.size() < total));
  }

  /** Creates an unpublished draft. Lifecycle, ownership and prices are server controlled. */
  @Override
  public EventResponse create(String organizationId, JsonNode body) {
    UUID orgId = support.organization(organizationId);
    Access current = support.resolve(orgId);
    support.requireWriter(current);
    validate(body, true);
    var actor = UserContextHolder.get();
    if (actor == null || actor.getUserId() == null)
      throw new EventException(ErrorCode.UNAUTHORIZED);
    UUID id = UUID.randomUUID();
    Event event =
        Event.builder()
            .id(id)
            .orgId(orgId)
            .createdBy(actor.getUserId())
            .slug(slug(body.get("name").get("vi").textValue(), id))
            .status(Event.Status.DRAFT)
            .revision(0L)
            .faqs(List.of())
            .ticketClasses(List.of())
            .build();
    apply(event, body);
    // Register first: an ambiguous RPC outcome cannot expose an inaccessible Catalog draft.
    // A failed Mongo insert can leave a harmless assignment to a non-existent UUID.
    access.registerCreatedEvent(orgId, actor.getUserId(), id);
    return EventResponse.from(mongo.insert(event));
  }

  /** Reads only undeleted events of the current organization. */
  @Override
  public EventResponse get(String organizationId, String eventId) {
    Event event = support.load(organizationId, eventId);
    support.requireEvent(support.resolve(event.getOrgId()), event.getId(), false);
    return EventResponse.from(event);
  }

  /** Updates only supplied content fields; stale reads never overwrite concurrent changes. */
  @Override
  public EventResponse patch(String organizationId, String eventId, JsonNode body) {
    Event event = support.load(organizationId, eventId);
    support.requireEvent(support.resolve(event.getOrgId()), event.getId(), true);
    validate(body, false);
    if (!EDITABLE.contains(event.getStatus())) {
      throw new EventException(ErrorCode.CATALOG_EVENT_STATE_CONFLICT);
    }
    boolean reviewed =
        event.getFirstApprovedAt() != null
            || event.getFeeLockedAt() != null
            || event.getStatus() == Event.Status.APPROVED
            || event.getStatus() == Event.Status.PUBLISHED
            || (event.getApproval() != null
                && event.getApproval().getStatus() == Event.ApprovalStatus.APPROVED);
    if (reviewed
        && (body.has("name") || body.has("venue") || body.has("categoryId") || body.has("rules"))) {
      throw new EventException(ErrorCode.CATALOG_EVENT_REVIEW_REQUIRED);
    }
    apply(event, body);
    Update update = new Update().set("updatedAt", Instant.now()).inc("revision", 1L);
    body.fieldNames().forEachRemaining(field -> update.set(field, fieldValue(event, field)));
    Event saved =
        mongo.findAndModify(
            Query.query(support.guard(organizationId, event)),
            update,
            FindAndModifyOptions.options().returnNew(true),
            Event.class);
    if (saved == null) throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    return EventResponse.from(saved);
  }

  /** Soft deletes only drafts never approved; source documents and child data remain auditable. */
  @Override
  public void delete(String organizationId, String eventId) {
    Event event = support.load(organizationId, eventId);
    support.requireEvent(support.resolve(event.getOrgId()), event.getId(), true);
    if (event.getStatus() != Event.Status.DRAFT
        || event.getFirstApprovedAt() != null
        || event.getFeeLockedAt() != null
        || event.getApproval() != null) {
      throw new EventException(ErrorCode.CATALOG_EVENT_STATE_CONFLICT);
    }
    Criteria criteria = support.guard(organizationId, event);
    Instant now = Instant.now();
    var result =
        mongo.updateFirst(
            Query.query(criteria),
            new Update().set("deletedAt", now).set("updatedAt", now).inc("revision", 1L),
            Event.class);
    if (result.getModifiedCount() != 1)
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
  }

  private void validate(JsonNode body, boolean create) {
    if (!body.isObject() || body.isEmpty()) invalid();
    body.fieldNames()
        .forEachRemaining(
            field -> {
              if (!CONTENT.contains(field))
                throw new EventException(ErrorCode.CATALOG_EVENT_FIELD_NOT_ALLOWED);
              if (body.get(field).isNull()) invalid();
            });
    if (create && (!body.has("name") || !body.has("categoryId") || !body.has("venue"))) invalid();
    for (String field : List.of("name", "description", "rules")) {
      if (body.has(field)) localized(body.get(field));
    }
    if (body.has("categoryId")) {
      JsonNode id = body.get("categoryId");
      if (!id.isTextual() || !ObjectId.isValid(id.textValue())) invalid();
      categories
          .findById(new ObjectId(id.textValue()))
          .filter(Category::isActive)
          .orElseThrow(() -> new EventException(ErrorCode.CATALOG_CATEGORY_INVALID));
    }
    if (body.has("venue")) venue(body.get("venue"));
    if (body.has("faqs")) {
      if (!body.get("faqs").isArray()) invalid();
      body.get("faqs")
          .forEach(
              faq -> {
                fields(faq, Set.of("question", "answer"));
                localized(faq.get("question"));
                localized(faq.get("answer"));
              });
    }
  }

  private void venue(JsonNode venue) {
    fields(venue, Set.of("name", "city", "address", "location", "maxCapacity"));
    localized(venue.get("name"));
    localized(venue.get("address"));
    JsonNode city = venue.get("city");
    fields(city, Set.of("code", "name"));
    text(city.get("code"));
    localized(city.get("name"));
    JsonNode capacity = venue.get("maxCapacity");
    if (!capacity.isIntegralNumber() || !capacity.canConvertToInt() || capacity.intValue() < 1)
      invalid();
    JsonNode location = venue.get("location");
    fields(location, Set.of("type", "coordinates"));
    if (!location.get("type").isTextual() || !"Point".equals(location.get("type").textValue()))
      invalid();
    JsonNode coordinates = location.get("coordinates");
    if (!coordinates.isArray() || coordinates.size() != 2) invalid();
    for (int i = 0; i < 2; i++) {
      JsonNode coordinate = coordinates.get(i);
      double bound = i == 0 ? 180 : 90;
      if (!coordinate.isNumber()
          || !Double.isFinite(coordinate.doubleValue())
          || Math.abs(coordinate.doubleValue()) > bound) invalid();
    }
  }

  private void localized(JsonNode node) {
    fields(node, Set.of("vi", "en"));
    text(node.get("vi"));
    text(node.get("en"));
  }

  private void text(JsonNode node) {
    if (node == null || !node.isTextual() || node.textValue().isBlank()) invalid();
  }

  private void fields(JsonNode node, Set<String> allowed) {
    if (node == null || !node.isObject() || node.size() != allowed.size()) invalid();
    for (String field : allowed) if (!node.hasNonNull(field)) invalid();
  }

  private void invalid() {
    throw new EventException(ErrorCode.CATALOG_EVENT_INPUT_INVALID);
  }

  private void apply(Event event, JsonNode body) {
    if (body.has("name"))
      event.setName(json.convertValue(body.get("name"), Category.LocalizedString.class));
    if (body.has("categoryId"))
      event.setCategoryId(new ObjectId(body.get("categoryId").textValue()));
    if (body.has("venue")) event.setVenue(json.convertValue(body.get("venue"), Event.Venue.class));
    if (body.has("description"))
      event.setDescription(
          json.convertValue(body.get("description"), Category.LocalizedString.class));
    if (body.has("rules"))
      event.setRules(json.convertValue(body.get("rules"), Category.LocalizedString.class));
    if (body.has("faqs"))
      event.setFaqs(List.of(json.convertValue(body.get("faqs"), Event.Faq[].class)));
  }

  private Object fieldValue(Event event, String field) {
    return switch (field) {
      case "name" -> event.getName();
      case "categoryId" -> event.getCategoryId();
      case "venue" -> event.getVenue();
      case "description" -> event.getDescription();
      case "rules" -> event.getRules();
      case "faqs" -> event.getFaqs();
      default -> throw new EventException(ErrorCode.CATALOG_EVENT_FIELD_NOT_ALLOWED);
    };
  }

  private String slug(String name, UUID id) {
    String base =
        Normalizer.normalize(name, Normalizer.Form.NFD)
            .replaceAll("\\p{M}+", "")
            .replace('đ', 'd')
            .replace('Đ', 'D')
            .toLowerCase(java.util.Locale.ROOT)
            .replaceAll("[^a-z0-9]+", "-")
            .replaceAll("^-|-$", "");
    return (base.isEmpty() ? "event" : base) + "-" + id;
  }
}
