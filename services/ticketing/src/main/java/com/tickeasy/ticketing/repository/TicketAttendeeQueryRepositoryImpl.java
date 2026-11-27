package com.tickeasy.ticketing.repository;

import com.tickeasy.common.validation.Patterns;
import com.tickeasy.ticketing.model.entity.Ticket;
import com.tickeasy.ticketing.service.CheckinPrivacyUtil;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.TypedQuery;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Order;
import jakarta.persistence.criteria.Path;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import org.hibernate.query.criteria.HibernateCriteriaBuilder;
import org.hibernate.query.criteria.JpaExpression;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Repository;

@Repository
public class TicketAttendeeQueryRepositoryImpl implements TicketAttendeeQueryRepository {

  @PersistenceContext private EntityManager entityManager;

  @Override
  public Page<Ticket> findAttendees(
      UUID eventId,
      UUID sessionId,
      String ticketClassName,
      Ticket.Status status,
      String query,
      Pageable pageable) {
    CriteriaBuilder cb = entityManager.getCriteriaBuilder();

    CriteriaQuery<Ticket> dataQuery = cb.createQuery(Ticket.class);
    Root<Ticket> dataRoot = dataQuery.from(Ticket.class);
    List<Predicate> dataPredicates =
        buildPredicates(cb, dataRoot, eventId, sessionId, ticketClassName, status, query);
    dataQuery.where(dataPredicates.toArray(Predicate[]::new));
    List<Order> orders = toOrders(cb, dataRoot, pageable.getSort());
    if (!orders.isEmpty()) {
      dataQuery.orderBy(orders);
    }

    TypedQuery<Ticket> typedQuery = entityManager.createQuery(dataQuery);
    if (pageable.isPaged()) {
      typedQuery.setFirstResult((int) pageable.getOffset());
      typedQuery.setMaxResults(pageable.getPageSize());
    }
    List<Ticket> content = typedQuery.getResultList();

    CriteriaQuery<Long> countQuery = cb.createQuery(Long.class);
    Root<Ticket> countRoot = countQuery.from(Ticket.class);
    List<Predicate> countPredicates =
        buildPredicates(cb, countRoot, eventId, sessionId, ticketClassName, status, query);
    countQuery.select(cb.count(countRoot));
    countQuery.where(countPredicates.toArray(Predicate[]::new));
    long total = entityManager.createQuery(countQuery).getSingleResult();

    return new PageImpl<>(content, pageable, total);
  }

  @Override
  public List<Ticket> findAttendeesBatch(
      UUID eventId,
      UUID sessionId,
      String ticketClassName,
      Ticket.Status status,
      String query,
      Instant afterIssuedAt,
      UUID afterId,
      int limit) {
    CriteriaBuilder cb = entityManager.getCriteriaBuilder();
    CriteriaQuery<Ticket> dataQuery = cb.createQuery(Ticket.class);
    Root<Ticket> dataRoot = dataQuery.from(Ticket.class);
    List<Predicate> predicates =
        buildPredicates(cb, dataRoot, eventId, sessionId, ticketClassName, status, query);
    if (afterId != null) {
      Path<Instant> issuedAtPath = dataRoot.get("issuedAt");
      Path<UUID> idPath = dataRoot.get("id");
      if (afterIssuedAt != null) {
        predicates.add(
            cb.or(
                cb.greaterThan(issuedAtPath, afterIssuedAt),
                cb.and(cb.equal(issuedAtPath, afterIssuedAt), cb.greaterThan(idPath, afterId)),
                cb.isNull(issuedAtPath)));
      } else {
        predicates.add(cb.and(cb.isNull(issuedAtPath), cb.greaterThan(idPath, afterId)));
      }
    }
    dataQuery.where(predicates.toArray(Predicate[]::new));
    dataQuery.orderBy(cb.asc(dataRoot.get("issuedAt")), cb.asc(dataRoot.get("id")));
    TypedQuery<Ticket> typedQuery = entityManager.createQuery(dataQuery);
    typedQuery.setMaxResults(limit);
    return typedQuery.getResultList();
  }

  private List<Predicate> buildPredicates(
      CriteriaBuilder cb,
      Root<Ticket> root,
      UUID eventId,
      UUID sessionId,
      String ticketClassName,
      Ticket.Status status,
      String query) {
    List<Predicate> predicates = new ArrayList<>();
    predicates.add(cb.equal(root.get("eventId"), eventId));
    if (sessionId != null) {
      predicates.add(cb.equal(root.get("sessionId"), sessionId));
    }
    if (ticketClassName != null && !ticketClassName.isBlank()) {
      predicates.add(cb.equal(root.get("ticketClassName"), ticketClassName));
    }
    if (status != null) {
      predicates.add(cb.equal(root.get("status"), status));
    }
    if (query != null && !query.isBlank()) {
      String trimmed = query.trim();
      String likePattern =
          "%" + CheckinPrivacyUtil.escapeLike(trimmed.toLowerCase(Locale.ROOT)) + "%";
      Predicate nameMatch =
          cb.like(cb.lower(cb.coalesce(root.get("customerName"), "")), likePattern, '\\');
      Predicate phoneMatch =
          cb.like(cb.lower(cb.coalesce(root.get("customerPhone"), "")), likePattern, '\\');
      Predicate emailMatch =
          cb.like(cb.lower(cb.coalesce(root.get("customerEmail"), "")), likePattern, '\\');
      Predicate seatMatch =
          cb.like(cb.lower(cb.coalesce(root.get("seatLabel"), "")), likePattern, '\\');
      Predicate orderMatch =
          trimmed.matches(Patterns.UUID)
              ? cb.equal(root.get("orderId"), UUID.fromString(trimmed))
              : cb.like(cb.lower(orderIdAsString(cb, root)), likePattern, '\\');
      predicates.add(cb.or(nameMatch, phoneMatch, emailMatch, seatMatch, orderMatch));
    }
    return predicates;
  }

  private static Expression<String> orderIdAsString(CriteriaBuilder cb, Root<Ticket> root) {
    Path<UUID> orderIdPath = root.get("orderId");
    if (cb instanceof HibernateCriteriaBuilder hcb
        && orderIdPath instanceof JpaExpression<?> jpaExpr) {
      return hcb.cast(jpaExpr, String.class);
    }
    return cb.function("text", String.class, orderIdPath);
  }

  private List<Order> toOrders(CriteriaBuilder cb, Root<Ticket> root, Sort sort) {
    List<Order> orders = new ArrayList<>();
    for (Sort.Order order : sort) {
      Path<?> path = root.get(order.getProperty());
      orders.add(order.isAscending() ? cb.asc(path) : cb.desc(path));
    }
    return orders;
  }
}
