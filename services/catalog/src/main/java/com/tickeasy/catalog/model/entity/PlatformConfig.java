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
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

@Document("platform_configs")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PlatformConfig {
  @Id private ObjectId id;

  @Field("key")
  private String key;

  @Field("defaultFeeRateBp")
  private Integer defaultFeeRateBp;

  @Field("buyerCancellationMaxRefundRateBp")
  private Integer buyerCancellationMaxRefundRateBp;

  @Field("refundPolicyConfigVersion")
  private String refundPolicyConfigVersion;

  @Field("gatewayPaymentFeeRateBp")
  private Integer gatewayPaymentFeeRateBp;

  @Field("gatewayRefundFeeRateBp")
  private Integer gatewayRefundFeeRateBp;

  @Field("financeConfigVersion")
  private String financeConfigVersion;

  @Field("currency")
  private String currency;

  @Field("updatedBy")
  private ObjectId updatedBy;

  @Field("updatedByUserId")
  private UUID updatedByUserId;

  @Field("reservationTtlSeconds")
  private Integer reservationTtlSeconds;

  @Field("maxTicketsPerOrderDefault")
  private Integer maxTicketsPerOrderDefault;

  @Field("waitingRoomThreshold")
  private Integer waitingRoomThreshold;

  @Field("checkinWindowBeforeMinutes")
  private Integer checkinWindowBeforeMinutes;

  @Field("checkinWindowAfterMinutes")
  private Integer checkinWindowAfterMinutes;

  @Field("eventReviewSlaBusinessDays")
  private Integer eventReviewSlaBusinessDays;

  @Field("maxTicketsPerAccountLimit")
  private Integer maxTicketsPerAccountLimit;

  @LastModifiedDate
  @Field("updatedAt")
  private Instant updatedAt;
}
