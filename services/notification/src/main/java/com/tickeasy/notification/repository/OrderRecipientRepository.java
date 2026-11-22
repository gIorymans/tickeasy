package com.tickeasy.notification.repository;

import com.tickeasy.notification.model.entity.OrderRecipient;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrderRecipientRepository extends JpaRepository<OrderRecipient, UUID> {

  /** One deliverable address and a buyer account that owns it. */
  interface Recipient {
    String getAddress();

    String getAccountId();
  }

  /** One audience row: a session and the number of distinct addresses in it. */
  interface SessionCount {
    UUID getSessionId();

    long getCount();
  }

  @Query(
      value =
          """
          select r.session_id as sessionId, count(distinct lower(r.contact_email)) as count
          from order_recipients r
          where r.org_id = :orgId and r.event_id = :eventId and r.status = 'PAID'
            and r.contact_email is not null and r.contact_email <> ''
          group by r.session_id
          """,
      nativeQuery = true)
  List<SessionCount> countEmailBySession(
      @Param("orgId") UUID orgId, @Param("eventId") UUID eventId);

  @Query(
      value =
          """
          select r.session_id as sessionId, count(distinct r.contact_phone) as count
          from order_recipients r
          where r.org_id = :orgId and r.event_id = :eventId and r.status = 'PAID'
            and r.contact_phone is not null and r.contact_phone <> ''
          group by r.session_id
          """,
      nativeQuery = true)
  List<SessionCount> countSmsBySession(@Param("orgId") UUID orgId, @Param("eventId") UUID eventId);

  /** Distinct emails of the whole event, one holder with several sessions counted once. */
  @Query(
      value =
          """
          select count(distinct lower(r.contact_email))
          from order_recipients r
          where r.org_id = :orgId and r.event_id = :eventId and r.status = 'PAID'
            and r.contact_email is not null and r.contact_email <> ''
          """,
      nativeQuery = true)
  long countEmailTotal(@Param("orgId") UUID orgId, @Param("eventId") UUID eventId);

  /** Distinct phone numbers of the whole event. */
  @Query(
      value =
          """
          select count(distinct r.contact_phone)
          from order_recipients r
          where r.org_id = :orgId and r.event_id = :eventId and r.status = 'PAID'
            and r.contact_phone is not null and r.contact_phone <> ''
          """,
      nativeQuery = true)
  long countSmsTotal(@Param("orgId") UUID orgId, @Param("eventId") UUID eventId);

  /** Distinct emails of a campaign scope, a page at a time ordered by address. */
  @Query(
      value =
          """
          select lower(r.contact_email) as address, max(cast(r.buyer_account_id as text)) as accountId
          from order_recipients r
          where r.org_id = :orgId and r.event_id = :eventId and r.status = 'PAID'
            and (cast(:sessionId as uuid) is null or r.session_id = cast(:sessionId as uuid))
            and r.contact_email is not null and r.contact_email <> ''
          group by lower(r.contact_email)
          order by address
          limit :limit offset :offset
          """,
      nativeQuery = true)
  List<Recipient> findEmailRecipients(
      @Param("orgId") UUID orgId,
      @Param("eventId") UUID eventId,
      @Param("sessionId") UUID sessionId,
      @Param("limit") int limit,
      @Param("offset") int offset);

  /** Distinct phone numbers of a campaign scope, a page at a time ordered by number. */
  @Query(
      value =
          """
          select r.contact_phone as address, max(cast(r.buyer_account_id as text)) as accountId
          from order_recipients r
          where r.org_id = :orgId and r.event_id = :eventId and r.status = 'PAID'
            and (cast(:sessionId as uuid) is null or r.session_id = cast(:sessionId as uuid))
            and r.contact_phone is not null and r.contact_phone <> ''
          group by r.contact_phone
          order by address
          limit :limit offset :offset
          """,
      nativeQuery = true)
  List<Recipient> findSmsRecipients(
      @Param("orgId") UUID orgId,
      @Param("eventId") UUID eventId,
      @Param("sessionId") UUID sessionId,
      @Param("limit") int limit,
      @Param("offset") int offset);

  /** Most recently updated order of the event that carries its name. */
  Optional<OrderRecipient> findFirstByOrgIdAndEventIdAndEventNameIsNotNullOrderByUpdatedAtDesc(
      UUID orgId, UUID eventId);

  /** True when the organization has at least one paid order of the session in this event. */
  boolean existsByOrgIdAndEventIdAndSessionIdAndStatus(
      UUID orgId, UUID eventId, UUID sessionId, String status);
}
