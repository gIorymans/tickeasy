package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.common.enums.EventStatus;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.mongodb.repository.MongoRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface EventRepository extends MongoRepository<Event, UUID>, EventRepositoryCustom {

  Optional<Event> findBySlug(String slug);

  /** Public read: undeleted event of one of the given statuses. */
  Optional<Event> findBySlugAndStatusInAndDeletedAtIsNull(
      String slug, Collection<EventStatus> statuses);

  List<Event> findByOrgId(UUID orgId);

  List<Event> findByOrgIdAndDeletedAtIsNull(UUID orgId);

  /** Undeleted events belonging to any of the given organizations. */
  List<Event> findByOrgIdInAndDeletedAtIsNull(Collection<UUID> orgIds);

  /** Undeleted events matching any of the given event identifiers. */
  List<Event> findByIdInAndDeletedAtIsNull(Collection<UUID> ids);

  /** Organization directory: undeleted events of one organization. */
  Page<Event> findByOrgIdAndDeletedAtIsNull(UUID orgId, Pageable pageable);

  /** Checks whether an organization has any undeleted events in the given statuses. */
  boolean existsByOrgIdAndStatusInAndDeletedAtIsNull(UUID orgId, Collection<EventStatus> statuses);

  /** Organization directory filtered by an exact status. */
  Page<Event> findByOrgIdAndStatusAndDeletedAtIsNull(
      UUID orgId, EventStatus status, Pageable pageable);

  /** One undeleted event by ID. */
  Optional<Event> findByIdAndDeletedAtIsNull(UUID id);

  /** One undeleted event of the organization; foreign or missing events are indistinguishable. */
  Optional<Event> findByIdAndOrgIdAndDeletedAtIsNull(UUID id, UUID orgId);

  /** Undeleted events that selected a seat-map template. */
  long countBySeatMapTemplateIdAndDeletedAtIsNull(ObjectId seatMapTemplateId);

  List<Event> findByCategoryId(ObjectId categoryId);

  List<Event> findByStatus(EventStatus status);

  List<Event> findByIsFeaturedTrueAndStatus(EventStatus status);
}
