package com.tickeasy.catalog.repository;

import com.tickeasy.catalog.model.entity.Event;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.bson.types.ObjectId;
import org.springframework.data.mongodb.core.FindAndModifyOptions;
import org.springframework.data.mongodb.core.MongoTemplate;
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
      Event event, Event.SalesPolicy salesPolicy, Instant saleStartAt, Instant saleEndAt) {
    return apply(
        event,
        revised(new Update())
            .set("salesPolicy", salesPolicy)
            .set("saleStartAt", saleStartAt)
            .set("saleEndAt", saleEndAt));
  }

  @Override
  public boolean updateRefundPolicyIfUnchanged(Event event, Event.RefundPolicy refundPolicy) {
    return apply(event, revised(new Update()).set("refundPolicy", refundPolicy));
  }

  @Override
  public boolean touchIfUnchanged(Event event) {
    return apply(event, revised(new Update()));
  }

  private boolean apply(Event event, Update update) {
    return mongo.updateFirst(unchanged(event), update, Event.class).getModifiedCount() == 1;
  }

  private Update revised(Update update) {
    return update.set("updatedAt", Instant.now()).inc("revision", 1L);
  }

  /** Matches the undeleted document only while all guard fields equal the loaded values. */
  private Query unchanged(Event event) {
    return Query.query(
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
            .is(event.getFeeLockedAt())
            .and("approval")
            .is(event.getApproval()));
  }
}
