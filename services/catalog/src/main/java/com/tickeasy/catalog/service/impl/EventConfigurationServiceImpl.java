package com.tickeasy.catalog.service.impl;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.EventSessionResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.EventSession;
import com.tickeasy.catalog.model.entity.Seat;
import com.tickeasy.catalog.model.entity.SeatMap;
import com.tickeasy.catalog.service.EventConfigurationService;
import com.tickeasy.common.exception.ErrorCode;
import com.tickeasy.common.storage.ObjectStorageService;
import java.io.IOException;
import java.time.Instant;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import javax.imageio.ImageIO;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.TransientDataAccessException;
import org.springframework.data.domain.Sort;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

/** Event-scoped schedule and independent seat snapshots, guarded by the parent revision. */
@Service
@RequiredArgsConstructor
public class EventConfigurationServiceImpl implements EventConfigurationService {
  private static final Set<String> TIMES =
      Set.of("startsAt", "endsAt", "checkinOpensAt", "checkinClosesAt");
  private final MongoTemplate mongo;
  private final EventServiceSupport support;
  private final ObjectProvider<ObjectStorageService> storage;

  @Value("${tickeasy.catalog.asset-base-url}")
  private String assetBaseUrl;

  /** Lists active sessions ordered by start time; assigned check-in staff may read them. */
  @Override
  public List<EventSessionResponse> list(String org, String eventId) {
    Event event = authorized(org, eventId, false);
    return sessions(event).stream().map(EventSessionResponse::from).toList();
  }

  /** Adds a draft session and clones the selected template, if the wizard has selected one. */
  @Transactional("catalogTransactionManager")
  @Override
  public EventSessionResponse create(String org, String eventId, JsonNode body) {
    Event event = authorized(org, eventId, true);
    editable(event);
    EventSession session =
        EventSession.builder()
            .id(new ObjectId())
            .eventId(event.getId())
            .status(EventSession.Status.SCHEDULED)
            .createdAt(Instant.now())
            .build();
    applyTimes(session, body, true);
    EventSession last =
        mongo.findOne(
            Query.query(Criteria.where("eventId").is(event.getId()))
                .with(Sort.by(Sort.Direction.DESC, "sessionNo")),
            EventSession.class);
    if (last != null && last.getSessionNo() == Integer.MAX_VALUE) invalid();
    session.setSessionNo(last == null ? 1 : last.getSessionNo() + 1);
    touch(org, event, new Update());
    if (event.getSeatMapTemplateId() != null)
      session.setSeatMapId(cloneMap(event, template(event, event.getSeatMapTemplateId())));
    session.setUpdatedAt(Instant.now());
    return EventSessionResponse.from(mongo.insert(session));
  }

  /** Patches supplied times atomically; reviewed schedules must use the approval flow. */
  @Transactional("catalogTransactionManager")
  @Override
  public EventSessionResponse patch(String org, String eventId, String sessionId, JsonNode body) {
    Event event = authorized(org, eventId, true);
    editable(event);
    EventSession session = session(event, sessionId);
    if (session.getStatus() != EventSession.Status.SCHEDULED)
      throw new EventException(ErrorCode.CATALOG_EVENT_STATE_CONFLICT);
    applyTimes(session, body, false);
    touch(org, event, new Update());
    session.setUpdatedAt(Instant.now());
    return EventSessionResponse.from(mongo.save(session));
  }

  /** Soft deletes a never-approved draft session; this does not cancel sold tickets. */
  @Transactional("catalogTransactionManager")
  @Override
  public void delete(String org, String eventId, String sessionId) {
    Event event = authorized(org, eventId, true);
    editable(event);
    EventSession session = session(event, sessionId);
    if (session.getStatus() != EventSession.Status.SCHEDULED)
      throw new EventException(ErrorCode.CATALOG_EVENT_STATE_CONFLICT);
    touch(org, event, new Update());
    session.setDeletedAt(Instant.now());
    session.setUpdatedAt(session.getDeletedAt());
    mongo.save(session);
  }

  /** Selects an organization template and snapshots fresh map/seat IDs for every session. */
  @Transactional("catalogTransactionManager")
  @Override
  public List<EventSessionResponse> seatMap(String org, String eventId, JsonNode body) {
    Event event = authorized(org, eventId, true);
    editable(event);
    if (!body.isObject() || body.size() != 1 || !body.path("seatMapId").isTextual())
      throw new EventException(ErrorCode.CATALOG_EVENT_INPUT_INVALID);
    ObjectId id =
        objectId(body.path("seatMapId").textValue(), ErrorCode.CATALOG_SEAT_MAP_ID_INVALID);
    SeatMap source = template(event, id);
    List<EventSession> sessions = sessions(event);
    for (EventSession session : sessions) {
      if (session.getStatus() != EventSession.Status.SCHEDULED)
        throw new EventException(ErrorCode.CATALOG_EVENT_STATE_CONFLICT);
    }
    // Selecting the same immutable template is a no-op, preserving PUT retry semantics.
    if (id.equals(event.getSeatMapTemplateId()))
      return sessions.stream().map(EventSessionResponse::from).toList();
    touch(org, event, new Update().set("seatMapTemplateId", id));
    // Lock the selected source so later sessions receive the same configuration.
    mongo.updateFirst(
        Query.query(Criteria.where("_id").is(id)),
        new Update().set("isLocked", true),
        SeatMap.class);
    for (EventSession session : sessions) {
      session.setSeatMapId(cloneMap(event, source));
      session.setUpdatedAt(Instant.now());
      mongo.save(session);
    }
    return sessions.stream().map(EventSessionResponse::from).toList();
  }

  /** Uploads a validated PNG/JPEG then atomically replaces the stable banner URL. */
  @Override
  public String banner(String org, String eventId, MultipartFile file) {
    Event event = authorized(org, eventId, true);
    if (!Set.of(
            Event.Status.DRAFT,
            Event.Status.REJECTED,
            Event.Status.APPROVED,
            Event.Status.PUBLISHED)
        .contains(event.getStatus()))
      throw new EventException(ErrorCode.CATALOG_EVENT_STATE_CONFLICT);
    if (file == null
        || file.isEmpty()
        || file.getSize() > 5 * 1024 * 1024
        || file.getContentType() == null
        || !Set.of("image/png", "image/jpeg").contains(file.getContentType()))
      throw new EventException(ErrorCode.CATALOG_BANNER_INVALID);
    String format;
    try (var input = ImageIO.createImageInputStream(file.getInputStream())) {
      var readers = ImageIO.getImageReaders(input);
      if (!readers.hasNext()) throw new EventException(ErrorCode.CATALOG_BANNER_INVALID);
      var reader = readers.next();
      try {
        reader.setInput(input);
        format = reader.getFormatName().toLowerCase(java.util.Locale.ROOT);
        if (!(format.equals("png") || format.equals("jpeg"))
            || !file.getContentType().equals("image/" + format)
            || reader.getWidth(0) < 1
            || reader.getHeight(0) < 1
            || (long) reader.getWidth(0) * reader.getHeight(0) > 40_000_000L)
          throw new EventException(ErrorCode.CATALOG_BANNER_INVALID);
        if (reader.read(0) == null) throw new EventException(ErrorCode.CATALOG_BANNER_INVALID);
      } finally {
        reader.dispose();
      }
    } catch (IOException exception) {
      throw new EventException(ErrorCode.CATALOG_BANNER_INVALID);
    }
    ObjectStorageService assets = storage.getIfAvailable();
    if (assets == null) throw new EventException(ErrorCode.CATALOG_STORAGE_UNAVAILABLE);
    String key = "events/" + event.getId() + "/banners/" + UUID.randomUUID() + "." + format;
    String url = assetBaseUrl.replaceAll("/+$", "") + "/" + key;
    try (var input = file.getInputStream()) {
      assets.upload(key, input, file.getSize(), file.getContentType());
    } catch (IOException exception) {
      throw new EventException(ErrorCode.STORAGE_ERROR);
    }
    // Retain unreferenced objects on ambiguous database outcomes; lifecycle cleanup handles them.
    touch(org, event, new Update().set("bannerUrl", url));
    return url;
  }

  private Event authorized(String org, String eventId, boolean write) {
    Event event = support.load(org, eventId);
    support.requireEvent(support.resolve(event.getOrgId()), event.getId(), write);
    return event;
  }

  private void editable(Event event) {
    if (event.getFirstApprovedAt() != null
        || event.getFeeLockedAt() != null
        || event.getStatus() == Event.Status.APPROVED
        || event.getStatus() == Event.Status.PUBLISHED
        || (event.getApproval() != null
            && event.getApproval().getStatus() == Event.ApprovalStatus.APPROVED))
      throw new EventException(ErrorCode.CATALOG_EVENT_REVIEW_REQUIRED);
    if (!Set.of(Event.Status.DRAFT, Event.Status.REJECTED).contains(event.getStatus()))
      throw new EventException(ErrorCode.CATALOG_EVENT_STATE_CONFLICT);
  }

  private List<EventSession> sessions(Event event) {
    return mongo.find(
        Query.query(Criteria.where("eventId").is(event.getId()).and("deletedAt").is(null))
            .with(Sort.by("startsAt", "sessionNo", "_id")),
        EventSession.class);
  }

  private EventSession session(Event event, String value) {
    EventSession session =
        mongo.findOne(
            Query.query(
                Criteria.where("_id")
                    .is(objectId(value, ErrorCode.CATALOG_SESSION_ID_INVALID))
                    .and("eventId")
                    .is(event.getId())
                    .and("deletedAt")
                    .is(null)),
            EventSession.class);
    if (session == null) throw new EventException(ErrorCode.CATALOG_SESSION_NOT_FOUND);
    return session;
  }

  private SeatMap template(Event event, ObjectId id) {
    SeatMap map = mongo.findById(id, SeatMap.class);
    if (map == null || map.getEventId() == null)
      throw new EventException(ErrorCode.CATALOG_SEAT_MAP_NOT_FOUND);
    Event owner = mongo.findById(map.getEventId(), Event.class);
    if (owner == null || owner.getDeletedAt() != null || !event.getOrgId().equals(owner.getOrgId()))
      throw new EventException(ErrorCode.CATALOG_SEAT_MAP_NOT_FOUND);
    return map;
  }

  private ObjectId cloneMap(Event event, SeatMap source) {
    ObjectId id = new ObjectId();
    mongo.insert(
        SeatMap.builder()
            .id(id)
            .eventId(event.getId())
            .name(source.getName())
            .zones(source.getZones())
            .locked(true)
            .createdAt(Instant.now())
            .build());
    List<Seat> seats =
        mongo.find(Query.query(Criteria.where("seatMapId").is(source.getId())), Seat.class);
    if (!seats.isEmpty())
      mongo.insert(
          seats.stream()
              .map(
                  seat ->
                      Seat.builder()
                          .id(new ObjectId())
                          .seatMapId(id)
                          .zoneId(seat.getZoneId())
                          .row(seat.getRow())
                          .col(seat.getCol())
                          .label(seat.getLabel())
                          .build())
              .toList(),
          Seat.class);
    return id;
  }

  private void touch(String org, Event event, Update update) {
    try {
      if (mongo
              .updateFirst(
                  Query.query(support.guard(org, event)),
                  update.set("updatedAt", Instant.now()).inc("revision", 1L),
                  Event.class)
              .getModifiedCount()
          != 1) throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    } catch (TransientDataAccessException exception) {
      throw new EventException(ErrorCode.CATALOG_EVENT_CONCURRENT_UPDATE);
    }
  }

  private void applyTimes(EventSession session, JsonNode body, boolean create) {
    if (!body.isObject() || body.isEmpty()) invalid();
    body.fieldNames()
        .forEachRemaining(
            field -> {
              if (!TIMES.contains(field))
                throw new EventException(ErrorCode.CATALOG_EVENT_FIELD_NOT_ALLOWED);
            });
    if (create && !TIMES.stream().allMatch(body::has)) invalid();
    if (body.has("startsAt")) session.setStartsAt(time(body.get("startsAt")));
    if (body.has("endsAt")) session.setEndsAt(time(body.get("endsAt")));
    if (body.has("checkinOpensAt")) session.setCheckinOpensAt(time(body.get("checkinOpensAt")));
    if (body.has("checkinClosesAt")) session.setCheckinClosesAt(time(body.get("checkinClosesAt")));
    if (!session.getEndsAt().isAfter(session.getStartsAt())
        || !session.getCheckinClosesAt().isAfter(session.getCheckinOpensAt())) invalid();
  }

  private Instant time(JsonNode node) {
    if (node == null || !node.isTextual()) invalid();
    try {
      return Instant.parse(node.textValue());
    } catch (DateTimeParseException exception) {
      throw new EventException(ErrorCode.CATALOG_SESSION_INPUT_INVALID);
    }
  }

  private ObjectId objectId(String value, ErrorCode code) {
    if (value == null || !ObjectId.isValid(value)) throw new EventException(code);
    return new ObjectId(value);
  }

  private void invalid() {
    throw new EventException(ErrorCode.CATALOG_SESSION_INPUT_INVALID);
  }
}
