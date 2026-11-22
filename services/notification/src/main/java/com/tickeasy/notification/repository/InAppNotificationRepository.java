package com.tickeasy.notification.repository;

import com.tickeasy.notification.model.entity.InAppNotification;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface InAppNotificationRepository extends JpaRepository<InAppNotification, UUID> {
  Page<InAppNotification> findByAccountIdOrderByCreatedAtDesc(UUID id, Pageable pageable);

  Page<InAppNotification> findByAccountIdAndReadAtIsNullOrderByCreatedAtDesc(
      UUID id, Pageable pageable);

  Optional<InAppNotification> findByIdAndAccountId(UUID id, UUID accountId);

  long countByAccountIdAndReadAtIsNull(UUID id);

  /** Marks every unread notification of the account read; returns how many changed. */
  @Modifying(clearAutomatically = true, flushAutomatically = true)
  @Query(
      "update InAppNotification n set n.readAt = :now"
          + " where n.accountId = :accountId and n.readAt is null")
  int markAllRead(@Param("accountId") UUID accountId, @Param("now") Instant now);

  /** Marks one unread notification read; a repeated call changes nothing. */
  @Modifying(clearAutomatically = true, flushAutomatically = true)
  @Query(
      "update InAppNotification n set n.readAt = :now"
          + " where n.id = :id and n.accountId = :accountId and n.readAt is null")
  int markRead(@Param("id") UUID id, @Param("accountId") UUID accountId, @Param("now") Instant now);
}
