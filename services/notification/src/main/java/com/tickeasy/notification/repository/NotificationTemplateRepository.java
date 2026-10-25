package com.tickeasy.notification.repository;

import com.tickeasy.notification.model.entity.NotificationTemplate;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface NotificationTemplateRepository extends JpaRepository<NotificationTemplate, UUID> {
  Optional<NotificationTemplate> findByCodeAndChannelAndLocale(
      String code, NotificationTemplate.Channel channel, String locale);
}
