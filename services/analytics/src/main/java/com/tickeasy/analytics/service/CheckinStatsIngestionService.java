package com.tickeasy.analytics.service;

import com.tickeasy.analytics.model.dto.event.TicketCheckedInPayload;
import com.tickeasy.analytics.model.dto.event.TicketsIssuedPayload;

public interface CheckinStatsIngestionService {

  void recordTicketsIssued(TicketsIssuedPayload payload);

  void recordTicketCheckedIn(TicketCheckedInPayload payload);
}
