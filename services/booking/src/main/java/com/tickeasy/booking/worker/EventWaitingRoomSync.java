package com.tickeasy.booking.worker;

import com.tickeasy.booking.repository.CatalogEventSessionRepository;
import com.tickeasy.booking.repository.CatalogEventSessionRepository.WaitingRoomSession;
import com.tickeasy.booking.repository.EventWaitingRoomRedisRepository;
import com.tickeasy.common.enums.EventSessionStatus;
import java.util.List;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Writes the waiting room sale data of every session to Redis at startup. EVENT_APPROVED keeps it
 * current afterwards; this covers events approved before Booking published the data and a Redis
 * that lost its data.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class EventWaitingRoomSync {

  private final CatalogEventSessionRepository sessionRepository;
  private final EventWaitingRoomRedisRepository waitingRoomRepository;

  @EventListener(ApplicationReadyEvent.class)
  public void run() {
    try {
      List<WaitingRoomSession> sessions = sessionRepository.findWaitingRoomSessions();
      for (WaitingRoomSession session : sessions) {
        waitingRoomRepository.save(
            session.getSessionId().toString(),
            session.getEventId().toString(),
            session.getSaleStartAt(),
            session.getStatus() == EventSessionStatus.CANCELLED);
      }
      log.info("Published the waiting room sale data of {} sessions", sessions.size());
    } catch (RuntimeException e) {
      // Booking can still sell; until the next EVENT_APPROVED those sessions rely on SigNoz alerts.
      log.warn("Could not publish the waiting room sale data of sessions", e);
    }
  }
}
