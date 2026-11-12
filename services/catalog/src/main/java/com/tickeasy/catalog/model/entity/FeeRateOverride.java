package com.tickeasy.catalog.model.entity;

import java.time.Instant;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.bson.types.ObjectId;
import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.Id;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

@Document(collection = "fee_rate_overrides")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class FeeRateOverride {

  @Id private ObjectId id;

  @Field("scope")
  private Scope scope;

  @Field("targetId")
  private UUID targetId;

  @Field("feeRateBp")
  private Integer feeRateBp;

  @Field("reason")
  private String reason;

  @Field("effectiveFrom")
  private Instant effectiveFrom;

  @Field("effectiveTo")
  private Instant effectiveTo;

  @CreatedDate
  @Field("createdAt")
  private Instant createdAt;

  @LastModifiedDate
  @Field("updatedAt")
  private Instant updatedAt;

  @Field("createdBy")
  private UUID createdBy;

  @Field("updatedBy")
  private UUID updatedBy;

  @Field("deletedAt")
  private Instant deletedAt;

  public enum Scope {
    ORGANIZATION,
    EVENT
  }
}
