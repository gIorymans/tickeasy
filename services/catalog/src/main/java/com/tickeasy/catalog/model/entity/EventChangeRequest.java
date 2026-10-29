package com.tickeasy.catalog.model.entity;

import com.fasterxml.jackson.databind.JsonNode;
import java.time.Instant;
import java.util.UUID;
import lombok.*;
import org.bson.types.ObjectId;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

@Document("event_change_requests")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class EventChangeRequest {
  public enum Status {
    PENDING,
    APPROVED,
    REJECTED
  }

  @Id private ObjectId id;

  @Field("eventId")
  private UUID eventId;

  @Field("status")
  private Status status;

  @Field("submittedBy")
  private ObjectId submittedBy;

  @Field("reason")
  private String reason;

  @Field("changes")
  private JsonNode changes;

  @CreatedDate
  @Field("submittedAt")
  private Instant submittedAt;

  @Field("reviewedBy")
  private ObjectId reviewedBy;

  @Field("reviewedAt")
  private Instant reviewedAt;

  @Field("reviewNote")
  private String reviewNote;
}
