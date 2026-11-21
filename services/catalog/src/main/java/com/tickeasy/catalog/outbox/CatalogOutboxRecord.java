package com.tickeasy.catalog.outbox;

import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.bson.types.ObjectId;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

@Document(collection = "catalog_outbox_messages")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CatalogOutboxRecord {

  @Id private ObjectId id;

  @Field("eventId")
  private UUID eventId;

  @Field("aggregateType")
  private String aggregateType;

  @Field("aggregateId")
  private String aggregateId;

  @Field("topic")
  private String topic;

  @Field("eventType")
  private String eventType;

  @Field("eventVersion")
  private int eventVersion;

  @Field("producer")
  private String producer;

  @Field("correlationId")
  private String correlationId;

  @Field("causationId")
  private String causationId;

  @Field("payload")
  private String payload;

  @Field("status")
  private Status status;

  @Field("attemptCount")
  private int attemptCount;

  @Field("nextAttemptAt")
  private Instant nextAttemptAt;

  @Field("occurredAt")
  private Instant occurredAt;

  @Field("publishedAt")
  private Instant publishedAt;

  @Field("claimedAt")
  private Instant claimedAt;

  @Field("lastError")
  private String lastError;

  public enum Status {
    PENDING,
    PROCESSING,
    PUBLISHED,
    FAILED
  }
}
