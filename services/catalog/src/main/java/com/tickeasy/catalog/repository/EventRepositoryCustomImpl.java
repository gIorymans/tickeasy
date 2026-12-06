package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.common.enums.EventStatus;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.data.mongodb.core.aggregation.Aggregation;
import org.springframework.data.mongodb.core.aggregation.AggregationResults;
import org.springframework.data.mongodb.core.aggregation.GroupOperation;
import org.springframework.data.mongodb.core.aggregation.MatchOperation;
import org.springframework.data.mongodb.core.query.Criteria;
import org.springframework.data.mongodb.core.query.Query;
import org.springframework.data.mongodb.core.query.Update;

/** Spring Data fragment for {@link EventRepositoryCustom}; the one place writing event updates. */
@RequiredArgsConstructor
public class EventRepositoryCustomImpl implements EventRepositoryCustom {
  private final MongoTemplate mongo;

  @Override
  public Optional<Event> updateContentIfUnchanged(Event event) {
    Update update =
        revised(new Update())
            .set("name", event.getName())
            .set("categoryId", event.getCategoryId())
            .set("venue", event.getVenue())
            .set("description", event.getDescription())
            .set("rules", event.getRules())
            .set("faqs", event.getFaqs());
    return Optional.ofNullable(
        mongo.findAndModify(
            unchanged(event), update, FindAndModifyOptions.options().returnNew(true), Event.class));
  }

  @Override
  public boolean softDeleteIfUnchanged(Event event, Instant deletedAt) {
    return apply(event, revised(new Update()).set("deletedAt", deletedAt));
  }

  @Override
  public boolean updateBannerIfUnchanged(Event event, String bannerUrl) {
    return apply(event, revised(new Update()).set("bannerUrl", bannerUrl));
  }

  @Override
  public boolean updateSeatMapTemplateIfUnchanged(Event event, ObjectId seatMapTemplateId) {
    return apply(event, revised(new Update()).set("seatMapTemplateId", seatMapTemplateId));
  }

  @Override
  public boolean updateCustomZonesIfUnchanged(Event event, List<Event.CustomZone> customZones) {
    return apply(event, revised(new Update()).set("customZones", customZones));
  }

  @Override
  public boolean updateTicketClassesIfUnchanged(
      Event event, List<Event.TicketClass> ticketClasses, long minPrice, long maxPrice) {
    return apply(
        event,
        revised(new Update())
            .set("ticketClasses", ticketClasses)
            .set("minPrice", minPrice)
            .set("maxPrice", maxPrice));
  }

  @Override
  public boolean updateSalesPolicyIfUnchanged(
      Event event,
      Event.SalesPolicy salesPolicy,
      Instant saleStartAt,
      Instant saleEndAt,
      List<Event.TicketClass> ticketClasses) {
    Update update =
        revised(new Update())
            .set("salesPolicy", salesPolicy)
            .set("saleStartAt", saleStartAt)
            .set("saleEndAt", saleEndAt);
    if (ticketClasses != null) {
      update.set("ticketClasses", ticketClasses);
    }
    return apply(event, update);
  }

  @Override
  public boolean updateRefundPolicyIfUnchanged(Event event, Event.RefundPolicy refundPolicy) {
    return apply(event, revised(new Update()).set("refundPolicy", refundPolicy));
  }

  @Override
  public boolean touchIfUnchanged(Event event) {
    return apply(event, revised(new Update()));
  }

  @Override
  public boolean markFeaturedIfPublished(UUID eventId) {
    Criteria criteria = Criteria.where("_id").is(eventId);
    criteria.and("deletedAt").is(null);
    criteria.and("status").is(EventStatus.PUBLISHED);
    Update update = new Update().set("isFeatured", true);
    return mongo.updateFirst(Query.query(criteria), update, Event.class).getMatchedCount() == 1;
  }

  @Override
  public boolean unmarkFeatured(UUID eventId) {
    Query query = Query.query(Criteria.where("_id").is(eventId));
    Update update = new Update().set("isFeatured", false);
    return mongo.updateFirst(query, update, Event.class).getMatchedCount() == 1;
  }

  @Override
  public Map<ObjectId, Long> countUndeletedByCategory() {
    MatchOperation undeleted = Aggregation.match(Criteria.where("deletedAt").is(null));
    GroupOperation byCategory = Aggregation.group("categoryId").count().as("count");
    Aggregation aggregation = Aggregation.newAggregation(undeleted, byCategory);
    AggregationResults<CategoryCount> results =
        mongo.aggregate(aggregation, Event.class, CategoryCount.class);
    Map<ObjectId, Long> counts = new HashMap<>();
    for (CategoryCount row : results.getMappedResults()) {
      if (row.id() != null) {
        counts.put(row.id(), row.count());
      }
    }
    return counts;
  }

  @Override
  public List<String> findUndeletedSlugsByCategory(ObjectId categoryId) {
    Criteria criteria = Criteria.where("categoryId").is(categoryId);
    criteria.and("deletedAt").is(null);
    Query query = Query.query(criteria);
    query.fields().include("slug");
    List<Event> found = mongo.find(query, Event.class);
    return found.stream().map(Event::getSlug).toList();
  }

  @Override
  public List<UUID> findUndeletedIdsByCategory(ObjectId categoryId) {
    Criteria criteria = Criteria.where("categoryId").is(categoryId);
    criteria.and("deletedAt").is(null);
    Query query = Query.query(criteria);
    query.fields().include("_id");
    List<Event> found = mongo.find(query, Event.class);
    return found.stream().map(Event::getId).toList();
  }

  /** One row of the per-category count; {@code _id} holds the grouped category ID. */
  record CategoryCount(ObjectId id, long count) {}

  private boolean apply(Event event, Update update) {
    return mongo.updateFirst(unchanged(event), update, Event.class).getModifiedCount() == 1;
  }

  private Update revised(Update update) {
    return update.set("updatedAt", Instant.now()).inc("revision", 1L);
  }

  /** Matches the undeleted document only while all guard fields equal the loaded values. */
  private Query unchanged(Event event) {
    Criteria criteria =
        Criteria.where("_id")
            .is(event.getId())
            .and("orgId")
            .is(event.getOrgId())
            .and("deletedAt")
            .is(null)
            .and("revision")
            .is(event.getRevision())
            .and("status")
            .is(event.getStatus())
            .and("updatedAt")
            .is(event.getUpdatedAt())
            .and("firstApprovedAt")
            .is(event.getFirstApprovedAt())
            .and("feeLockedAt")
            .is(event.getFeeLockedAt());
    return Query.query(approvalUnchanged(criteria, event.getApproval()));
  }

  /**
   * Matches the approval field by field. An equality on the whole embedded document also compares
   * key order, and the review steps add keys with {@code $set} in an order that differs from the
   * entity, so a whole-document match never succeeds once an event has been claimed or reviewed.
   */
  private static Criteria approvalUnchanged(Criteria criteria, Event.ApprovalInfo approval) {
    if (approval == null) {
      return criteria.and("approval").is(null);
    }
    return criteria
        .and("approval.status")
        .is(approval.getStatus())
        .and("approval.submittedBy")
        .is(approval.getSubmittedBy())
        .and("approval.submittedAt")
        .is(approval.getSubmittedAt())
        .and("approval.assignedAdminId")
        .is(approval.getAssignedAdminId())
        .and("approval.claimedAt")
        .is(approval.getClaimedAt())
        .and("approval.reviewedBy")
        .is(approval.getReviewedBy())
        .and("approval.reviewedAt")
        .is(approval.getReviewedAt())
        .and("approval.reviewNote")
        .is(approval.getReviewNote());
  }
}
