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

@Document("platform_config_changes")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class PlatformConfigChange {

  @Id private ObjectId id;

  @Field("group")
  private String group;

  @Field("key")
  private String key;

  @Field("scope")
  private Scope scope;

  @Field("targetId")
  private UUID targetId;

  @Field("previousValue")
  private Integer previousValue;

  @Field("newValue")
  private Integer newValue;

  @Field("note")
  private String note;

  @Field("actorAccountId")
  private UUID actorAccountId;

  @Field("actorName")
  private String actorName;

  @Field("occurredAt")
  private Instant occurredAt;

  public enum Scope {
    PLATFORM,
    ORGANIZATION,
    EVENT
  }
}
