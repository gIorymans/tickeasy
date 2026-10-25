package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.PlatformDailyStat;
import java.time.LocalDate;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PlatformDailyStatRepository extends JpaRepository<PlatformDailyStat, LocalDate> {
  List<PlatformDailyStat> findByReportDateBetween(LocalDate from, LocalDate to);
}
