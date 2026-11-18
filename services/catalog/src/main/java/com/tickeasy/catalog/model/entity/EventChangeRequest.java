package com.tickeasy.catalog.model.entity;

import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.bson.types.ObjectId;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

@Document(collection = "event_change_requests")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class EventChangeRequest {

  @Id private ObjectId id;

  @Field("eventId")
  private UUID eventId;

  @Field("orgId")
  private UUID orgId;

  @Field("status")
  private Status status;

  @Field("requestedChanges")
  private Map<String, FieldDiff> requestedChanges;

  @Field("reason")
  private String reason;

  @Field("submittedBy")
  private UUID submittedBy;

  @CreatedDate
  @Field("submittedAt")
  private Instant submittedAt;

  @Field("assignedAdminId")
  private UUID assignedAdminId;

  @Field("claimedAt")
  private Instant claimedAt;

  @Field("reviewedBy")
  private UUID reviewedBy;

  @Field("reviewedAt")
  private Instant reviewedAt;

  @Field("reviewNote")
  private String reviewNote;

  @Field("revision")
  private Long revision;

  public enum Status {
    PENDING,
    IN_REVIEW,
    APPROVED,
    REJECTED,
    CANCELLED
  }

  @Getter
  @Setter
  @Builder
  @NoArgsConstructor
  @AllArgsConstructor
  public static class FieldDiff {
    @Field("oldValue")
    private Object oldValue;

    @Field("newValue")
    private Object newValue;
  }
}
