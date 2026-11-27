package com.tickeasy.ticketing.repository;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.tickeasy.ticketing.model.entity.Ticket;
import jakarta.persistence.EntityManager;
import jakarta.persistence.TypedQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Predicate;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.hibernate.query.criteria.HibernateCriteriaBuilder;
import org.hibernate.query.criteria.JpaCoalesce;
import org.hibernate.query.criteria.JpaCriteriaQuery;
import org.hibernate.query.criteria.JpaExpression;
import org.hibernate.query.criteria.JpaFunction;
import org.hibernate.query.criteria.JpaOrder;
import org.hibernate.query.criteria.JpaPath;
import org.hibernate.query.criteria.JpaPredicate;
import org.hibernate.query.criteria.JpaRoot;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.util.ReflectionTestUtils;

class TicketAttendeeQueryRepositoryImplTest {

  private static final UUID EVENT_ID = UUID.fromString("44444444-4444-4444-8444-444444444444");
  private static final UUID ORDER_UUID = UUID.fromString("88888888-8888-4888-8888-888888888888");

  private EntityManager entityManager;
  private HibernateCriteriaBuilder criteriaBuilder;
  private JpaPath<UUID> orderIdPath;
  private JpaPath<Instant> issuedAtPath;
  private JpaPath<UUID> idPath;
  private TypedQuery<Ticket> typedDataQuery;
  private TicketAttendeeQueryRepositoryImpl repository;

  @BeforeEach
  @SuppressWarnings("unchecked")
  void setUp() {
    entityManager = mock(EntityManager.class);
    criteriaBuilder = mock(HibernateCriteriaBuilder.class);
    JpaCriteriaQuery<Ticket> dataQuery = mock(JpaCriteriaQuery.class);
    JpaCriteriaQuery<Long> countQuery = mock(JpaCriteriaQuery.class);
    JpaRoot<Ticket> dataRoot = mock(JpaRoot.class);
    JpaRoot<Ticket> countRoot = mock(JpaRoot.class);
    orderIdPath = mock(JpaPath.class);
    issuedAtPath = mock(JpaPath.class);
    idPath = mock(JpaPath.class);
    JpaPath<Object> genericPath = mock(JpaPath.class);
    JpaExpression<String> castedOrderId = mock(JpaExpression.class);
    JpaCoalesce<Object> coalesce = mock(JpaCoalesce.class);
    JpaFunction<String> lowered = mock(JpaFunction.class);
    JpaPredicate predicate = mock(JpaPredicate.class);
    JpaOrder order = mock(JpaOrder.class);
    JpaExpression<Long> countExpr = mock(JpaExpression.class);
    typedDataQuery = mock(TypedQuery.class);
    TypedQuery<Long> typedCountQuery = mock(TypedQuery.class);

    when(entityManager.getCriteriaBuilder()).thenReturn(criteriaBuilder);
    when(criteriaBuilder.createQuery(Ticket.class)).thenReturn(dataQuery);
    when(criteriaBuilder.createQuery(Long.class)).thenReturn(countQuery);
    when(dataQuery.from(Ticket.class)).thenReturn(dataRoot);
    when(countQuery.from(Ticket.class)).thenReturn(countRoot);

    for (JpaRoot<Ticket> root : List.of(dataRoot, countRoot)) {
      when(root.<UUID>get("orderId")).thenReturn(orderIdPath);
      when(root.<Instant>get("issuedAt")).thenReturn(issuedAtPath);
      when(root.<UUID>get("id")).thenReturn(idPath);
      when(root.get("eventId")).thenReturn(genericPath);
      when(root.get("customerName")).thenReturn(genericPath);
      when(root.get("customerPhone")).thenReturn(genericPath);
      when(root.get("customerEmail")).thenReturn(genericPath);
      when(root.get("seatLabel")).thenReturn(genericPath);
    }

    when(criteriaBuilder.equal(any(), any())).thenReturn(predicate);
    when(criteriaBuilder.coalesce(any(), any())).thenReturn(coalesce);
    when(criteriaBuilder.lower(any())).thenReturn(lowered);
    when(criteriaBuilder.like(any(), anyString(), eq('\\'))).thenReturn(predicate);
    when(criteriaBuilder.or(any(Predicate[].class))).thenReturn(predicate);
    when(criteriaBuilder.or(any(), any(), any(), any(), any())).thenReturn(predicate);
    when(criteriaBuilder.and(any(Predicate[].class))).thenReturn(predicate);
    when(criteriaBuilder.and(any(Expression.class), any(Expression.class))).thenReturn(predicate);
    when(criteriaBuilder.greaterThan(any(Expression.class), any(Instant.class)))
        .thenReturn(predicate);
    when(criteriaBuilder.greaterThan(any(Expression.class), any(UUID.class))).thenReturn(predicate);
    when(criteriaBuilder.isNull(any())).thenReturn(predicate);
    when(criteriaBuilder.asc(any(Expression.class))).thenReturn(order);
    when(criteriaBuilder.cast(orderIdPath, String.class)).thenReturn(castedOrderId);
    when(criteriaBuilder.count(countRoot)).thenReturn(countExpr);

    when(entityManager.createQuery(dataQuery)).thenReturn(typedDataQuery);
    when(entityManager.createQuery(countQuery)).thenReturn(typedCountQuery);
    when(typedDataQuery.getResultList()).thenReturn(List.of());
    when(typedCountQuery.getSingleResult()).thenReturn(0L);

    repository = new TicketAttendeeQueryRepositoryImpl();
    ReflectionTestUtils.setField(repository, "entityManager", entityManager);
  }

  @Test
  void findAttendeesCastsOrderIdToSqlStringForNonUuidKeyword() {
    Page<Ticket> result =
        repository.findAttendees(EVENT_ID, null, null, null, "Nguyen", PageRequest.of(0, 20));

    assertThat(result.getTotalElements()).isZero();
    verify(criteriaBuilder, times(2)).cast(orderIdPath, String.class);
    verify(orderIdPath, never()).as(String.class);
  }

  @Test
  void findAttendeesUsesUuidEqualityWithoutStringCastForCanonicalUuidKeyword() {
    Page<Ticket> result =
        repository.findAttendees(
            EVENT_ID, null, null, null, ORDER_UUID.toString(), PageRequest.of(0, 20));

    assertThat(result.getTotalElements()).isZero();
    verify(criteriaBuilder, times(2)).equal(orderIdPath, ORDER_UUID);
    verify(criteriaBuilder, never()).cast(orderIdPath, String.class);
  }

  @Test
  void findAttendeesBatchUsesKeysetCursorWithoutRunningCountQuery() {
    Instant afterIssuedAt = Instant.parse("2026-11-27T08:00:00Z");

    List<Ticket> batch =
        repository.findAttendeesBatch(
            EVENT_ID, null, null, null, null, afterIssuedAt, ORDER_UUID, 500);

    assertThat(batch).isEmpty();
    verify(criteriaBuilder, never()).createQuery(Long.class);
    verify(criteriaBuilder, never()).count(any());
    verify(typedDataQuery).setMaxResults(500);
    verify(criteriaBuilder).greaterThan(issuedAtPath, afterIssuedAt);
    verify(criteriaBuilder).greaterThan(idPath, ORDER_UUID);
  }
}
