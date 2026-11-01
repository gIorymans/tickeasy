package com.tickeasy.common.outbox;

import com.tickeasy.common.event.EventEnvelope;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.UUID;
import java.util.function.Consumer;
import lombok.extern.slf4j.Slf4j;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

@Slf4j
public class JdbcInboxService implements InboxService {

  private final JdbcTemplate jdbcTemplate;
  private final TransactionTemplate transactionTemplate;
  private final Clock clock;
  private final String insertSql;

  public JdbcInboxService(
      JdbcTemplate jdbcTemplate,
      TransactionTemplate transactionTemplate,
      String tableName,
      Clock clock) {
    this.jdbcTemplate = jdbcTemplate;
    this.transactionTemplate = transactionTemplate;
    this.clock = clock;
    // The primary key (consumer, event_id) makes concurrent duplicates lose the insert race.
    this.insertSql =
        "INSERT INTO "
            + SqlIdentifiers.requireValid(tableName)
            + " (consumer, event_id, event_type, received_at, processed_at)"
            + " VALUES (?, ?, ?, ?, ?) ON CONFLICT (consumer, event_id) DO NOTHING";
  }

  @Override
  public boolean processOnce(
      String consumer, EventEnvelope envelope, Consumer<EventEnvelope> handler) {
    if (envelope == null || envelope.eventId() == null) {
      throw new IllegalArgumentException("Event envelope must carry an event_id");
    }
    Boolean processed =
        transactionTemplate.execute(
            status -> {
              if (!markProcessed(consumer, envelope.eventId(), envelope.eventType())) {
                return false;
              }
              handler.accept(envelope);
              return true;
            });
    if (!Boolean.TRUE.equals(processed)) {
      log.info(
          "Skipped duplicate event {} [{}] for consumer {}",
          envelope.eventId(),
          envelope.eventType(),
          consumer);
      return false;
    }
    return true;
  }

  @Override
  public boolean markProcessed(String consumer, UUID eventId, String eventType) {
    if (!TransactionSynchronizationManager.isActualTransactionActive()) {
      throw new IllegalStateException(
          "InboxService.markProcessed must run inside the transaction of the event handling");
    }
    if (consumer == null || consumer.isBlank()) {
      throw new IllegalArgumentException("consumer must not be blank");
    }
    OffsetDateTime now = OffsetDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);
    return jdbcTemplate.update(insertSql, consumer, eventId, eventType, now, now) == 1;
  }
}
