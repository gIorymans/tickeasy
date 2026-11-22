package com.tickeasy.catalog.model.entity;

import java.time.Instant;
import java.util.List;
import java.util.UUID;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

/** Catalog's local view of one organization suspension, keyed by Identity's suspension id. */
@Document(collection = "organization_sales_suspensions")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class OrganizationSalesSuspension {

  @Id private UUID id;

  @Field("organizationId")
  private UUID organizationId;

  @Field("active")
  private boolean active;

  @Field("pausedEventIds")
  private List<UUID> pausedEventIds;

  @Field("suspendedAt")
  private Instant suspendedAt;

  @Field("liftedAt")
  private Instant liftedAt;
}
