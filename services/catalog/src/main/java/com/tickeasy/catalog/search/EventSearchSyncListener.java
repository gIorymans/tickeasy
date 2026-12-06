package com.tickeasy.catalog.search;

import java.util.UUID;
import lombok.RequiredArgsConstructor;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Asynchronously synchronizes single-event Elasticsearch projections after the triggering MongoDB
 * transaction commits (or immediately when no transaction is active).
 */
@Component
@RequiredArgsConstructor
@ConditionalOnProperty(
    name = "tickeasy.catalog.search.enabled",
    havingValue = "true",
    matchIfMissing = true)
public class EventSearchSyncListener {

  private final EventSearchSynchronizer synchronizer;

  @Async("catalogSearchSyncExecutor")
  @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT, fallbackExecution = true)
  public void onSyncRequested(EventSearchSyncRequestedEvent event) {
    if (event == null || event.eventIds().isEmpty()) {
      return;
    }
    for (UUID eventId : event.eventIds()) {
      synchronizer.synchronizeEvent(eventId);
    }
  }
}
