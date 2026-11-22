package com.tickeasy.identity.service;

import com.tickeasy.common.event.KafkaTopics;
import com.tickeasy.common.outbox.OutboxMessage;
import com.tickeasy.identity.model.entity.Account;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Creates the events published when platform staff lock or unlock an account. */
@Component
public class AccountStatusEventFactory {

  public static final String ACCOUNT_LOCKED = "ACCOUNT_LOCKED";
  public static final String ACCOUNT_UNLOCKED = "ACCOUNT_UNLOCKED";

  private static final String AGGREGATE_TYPE = "ACCOUNT";

  /** The email lets Notification inform the owner without calling back into Identity. */
  public OutboxMessage accountLocked(
      Account account, UUID lockedBy, String reason, Instant lockedAt) {
    Map<String, Object> payload = basePayload(account);
    payload.put("lockedBy", lockedBy.toString());
    payload.put("reason", reason);
    payload.put("lockedAt", lockedAt.toString());
    return message(account, ACCOUNT_LOCKED, payload);
  }

  public OutboxMessage accountUnlocked(
      Account account, UUID unlockedBy, String reason, Instant unlockedAt) {
    Map<String, Object> payload = basePayload(account);
    payload.put("unlockedBy", unlockedBy.toString());
    payload.put("reason", reason);
    payload.put("unlockedAt", unlockedAt.toString());
    return message(account, ACCOUNT_UNLOCKED, payload);
  }

  private Map<String, Object> basePayload(Account account) {
    Map<String, Object> payload = new LinkedHashMap<>();
    payload.put("accountId", account.getId().toString());
    payload.put("email", account.getEmail());
    return payload;
  }

  private OutboxMessage message(Account account, String eventType, Map<String, Object> payload) {
    return OutboxMessage.builder()
        .topic(KafkaTopics.ACCOUNT_TOPIC)
        .aggregateType(AGGREGATE_TYPE)
        .aggregateId(account.getId().toString())
        .eventType(eventType)
        .eventVersion(1)
        .payload(payload)
        .build();
  }
}
