package com.tickeasy.analytics.service.impl;

import com.tickeasy.analytics.model.dto.event.TicketCheckedInPayload;
import com.tickeasy.analytics.model.dto.event.TicketsIssuedPayload;
import com.tickeasy.analytics.repository.SessionCheckinStatRepository;
import com.tickeasy.analytics.service.CheckinStatsIngestionService;
import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Slf4j
@Service
@RequiredArgsConstructor
public class CheckinStatsIngestionServiceImpl implements CheckinStatsIngestionService {

  private final SessionCheckinStatRepository sessionCheckinStatRepository;
  private final Clock clock;

  @Override
  @Transactional
  public void recordTicketsIssued(TicketsIssuedPayload payload) {
    UUID sessionId = UUID.fromString(payload.sessionId());
    UUID eventId = UUID.fromString(payload.catalogEventId());
    int issuedCount = payload.tickets().size();
    sessionCheckinStatRepository.upsertTicketsIssuedDelta(
        sessionId, eventId, issuedCount, Instant.now(clock));
    log.info("Recorded {} issued tickets for session {}", issuedCount, sessionId);
  }

  @Override
  @Transactional
  public void recordTicketCheckedIn(TicketCheckedInPayload payload) {
    UUID sessionId = UUID.fromString(payload.sessionId());
    UUID eventId = UUID.fromString(payload.catalogEventId());
    sessionCheckinStatRepository.upsertTicketCheckedInDelta(
        sessionId, eventId, 1, Instant.now(clock));
    log.info("Recorded ticket check-in {} for session {}", payload.ticketId(), sessionId);
  }
}
