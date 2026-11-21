package com.tickeasy.catalog.model.entity;

import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.bson.types.ObjectId;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.index.Indexed;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

/**
 * One event pinned to the home page by a platform admin, with its display position. {@code
 * events.isFeatured} mirrors the presence of this document for the public search projection.
 */
@Document(collection = "featured_events")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class FeaturedEvent {

  @Id private ObjectId id;

  @Indexed(unique = true)
  @Field("eventId")
  private UUID eventId;

  @Field("displayOrder")
  private Integer displayOrder;

  @Field("featuredAt")
  private Instant featuredAt;

  @Field("featuredBy")
  private UUID featuredBy;
}
