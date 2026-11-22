package com.tickeasy.catalog.model.entity;

import java.time.Instant;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

/**
 * Marks a Kafka event as processed; the id is consumer:eventId so a replay hits a duplicate key.
 */
@Document(collection = "catalog_inbox_messages")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class CatalogInboxRecord {

  @Id private String id;

  @Field("eventType")
  private String eventType;

  @Field("processedAt")
  private Instant processedAt;
}
