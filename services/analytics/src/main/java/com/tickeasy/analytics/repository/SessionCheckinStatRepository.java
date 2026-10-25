package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.SessionCheckinStat;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SessionCheckinStatRepository extends JpaRepository<SessionCheckinStat, UUID> {
  List<SessionCheckinStat> findByEventId(UUID id);
}
