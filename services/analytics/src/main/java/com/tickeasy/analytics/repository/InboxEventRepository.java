package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.InboxEvent;
import org.springframework.data.jpa.repository.JpaRepository;

public interface InboxEventRepository extends JpaRepository<InboxEvent, InboxEvent.Id> {}
