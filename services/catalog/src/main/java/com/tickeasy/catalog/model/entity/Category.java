package com.tickeasy.catalog.model.entity;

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

@Document(collection = "categories")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Category {

  @Id private ObjectId id;

  @Indexed(unique = true)
  @Field("slug")
  private String slug;

  @Field("name")
  private LocalizedString name;

  @Field("displayOrder")
  private Integer displayOrder;

  @Field("isActive")
  private boolean isActive;

  /** Multilingual string value. */
  @Getter
  @Setter
  @NoArgsConstructor
  @AllArgsConstructor
  @Builder
  public static class LocalizedString {

    @Field("vi")
    private String vi;

    @Field("en")
    private String en;
  }
}
