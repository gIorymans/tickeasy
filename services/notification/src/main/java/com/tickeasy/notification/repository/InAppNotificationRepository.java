package com.tickeasy.notification.repository;

import com.tickeasy.notification.model.entity.InAppNotification;
import java.util.UUID;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InAppNotificationRepository extends JpaRepository<InAppNotification, UUID> {
  Page<InAppNotification> findByAccountIdOrderByCreatedAtDesc(UUID id, Pageable pageable);

  long countByAccountIdAndReadAtIsNull(UUID id);
}
