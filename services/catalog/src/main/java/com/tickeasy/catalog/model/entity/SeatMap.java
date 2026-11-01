package com.tickeasy.catalog.model.entity;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.*;
import org.bson.types.ObjectId;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

@Document("seat_maps")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class SeatMap {
  @Id private ObjectId id;

  /** Owner of an organization template; absent on maps created before templates had an owner. */
  @Field("orgId")
  private UUID orgId;

  /** Optional for templates, which an organization builds before any event exists. */
  @Field("eventId")
  private UUID eventId;

  @Field("name")
  private String name;

  @Field("zones")
  private List<Zone> zones;

  @Field("isLocked")
  private boolean locked;

  /** True for the per-session copy of a template; such a copy is never listed as a template. */
  @Field("isSnapshot")
  private boolean snapshot;

  @CreatedDate
  @Field("createdAt")
  private Instant createdAt;

  @Getter
  @Setter
  @Builder
  @NoArgsConstructor
  @AllArgsConstructor
  public static class Zone {
    public enum Type {
      SEATED,
      GA
    }

    @Field("id")
    private String id;

    @Field("name")
    private String name;

    @Field("color")
    private String color;

    @Field("type")
    private Type type;

    @Field("capacity")
    private Integer capacity;
  }
}
