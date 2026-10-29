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
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

@Document(collection = "event_sessions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class EventSession {

  public enum Status {
    SCHEDULED,
    CANCELLED,
    COMPLETED
  }

  @Id private ObjectId id;

  @Field("eventId")
  private UUID eventId;

  @Field("sessionNo")
  private Integer sessionNo;

  @Field("startsAt")
  private Instant startsAt;

  @Field("endsAt")
  private Instant endsAt;

  @Field("checkinOpensAt")
  private Instant checkinOpensAt;

  @Field("checkinClosesAt")
  private Instant checkinClosesAt;

  @Field("seatMapId")
  private ObjectId seatMapId;

  @Field("status")
  private Status status;

  @Field("cancellation")
  private CancellationInfo cancellation;

  @Field("deletedAt")
  private Instant deletedAt;

  @Field("createdAt")
  private Instant createdAt;

  @Field("updatedAt")
  private Instant updatedAt;

  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class CancellationInfo {

    @Field("cancelledBy")
    private ObjectId cancelledBy;

    @Field("cancelledAt")
    private Instant cancelledAt;

    @Field("reason")
    private String reason;
  }
}
