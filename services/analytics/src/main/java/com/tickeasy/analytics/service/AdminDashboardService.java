package com.tickeasy.analytics.service;

import com.tickeasy.analytics.model.dto.dashboard.AdminDashboardGmvResponse;
import com.tickeasy.analytics.model.dto.dashboard.AdminDashboardSummaryResponse;
import com.tickeasy.analytics.model.dto.dashboard.AdminDashboardTopEventsResponse;
import java.time.LocalDate;

public interface AdminDashboardService {

  AdminDashboardSummaryResponse getSummary(LocalDate from, LocalDate to);

  AdminDashboardGmvResponse getGmvSeries(LocalDate from, LocalDate to);

  AdminDashboardTopEventsResponse getTopEvents(
      LocalDate from, LocalDate to, int limit, String sortBy);
}
