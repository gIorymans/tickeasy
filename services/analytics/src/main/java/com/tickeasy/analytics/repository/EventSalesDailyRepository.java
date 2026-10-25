package com.tickeasy.analytics.repository;

import com.tickeasy.analytics.model.entity.EventSalesDaily;
import java.time.LocalDate;
import java.util.*;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EventSalesDailyRepository
    extends JpaRepository<EventSalesDaily, EventSalesDaily.Id> {
  List<EventSalesDaily> findByIdEventIdAndIdSalesDateBetween(
      UUID eventId, LocalDate from, LocalDate to);
}
