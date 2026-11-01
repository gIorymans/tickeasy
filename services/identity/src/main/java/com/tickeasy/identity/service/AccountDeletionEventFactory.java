package com.tickeasy.identity.service;

import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Creates account lifecycle events without exposing outbox envelope details to orchestrators. */
@Component
public class AccountDeletionEventFactory {

  /** Creates the version-one event emitted after an account is anonymized. */
  public OutboxMessage accountDeleted(UUID accountId, Instant deletedAt) {
    return OutboxMessage.builder()
        .topic(KafkaTopics.ACCOUNT_TOPIC)
        .aggregateType("ACCOUNT")
        .aggregateId(accountId.toString())
        .eventType("ACCOUNT_DELETED")
        .eventVersion(1)
        .payload(Map.of("accountId", accountId.toString(), "deletedAt", deletedAt.toString()))
        .build();
  }
}
