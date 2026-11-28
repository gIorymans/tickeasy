package com.tickeasy.catalog.model.entity;

import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

/**
 * One session held by an unfinished refund request. The session id is the document id, so two
 * requests can never claim the same session: the second insert fails with a duplicate key or a
 * write conflict. Claims are removed when the request reaches REJECTED or COMPLETED.
 */
@Document(collection = "refund_request_sessions")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RefundRequestSessionClaim {

  @Id private String sessionId;

  @Field("refundRequestId")
  private UUID refundRequestId;

  @Field("eventId")
  private UUID eventId;

  @Field("claimedAt")
  private Instant claimedAt;
}
