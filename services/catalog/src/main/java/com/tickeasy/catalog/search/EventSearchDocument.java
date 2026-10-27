package com.tickeasy.catalog.search;

import java.time.Instant;
import java.util.List;
import lombok.Builder;
import lombok.Data;
import org.springframework.data.annotation.Id;
import org.springframework.data.elasticsearch.annotations.DateFormat;
import org.springframework.data.elasticsearch.annotations.Document;
import org.springframework.data.elasticsearch.annotations.Field;
import org.springframework.data.elasticsearch.annotations.FieldType;

/** Public search projection; MongoDB remains the source of truth. */
@Document(indexName = "#{@catalogSearchProperties.indexName}", createIndex = false)
@Data
@Builder
public class EventSearchDocument {
  @Id private String id;

  @Field(type = FieldType.Keyword)
  private String eventId;

  @Field(type = FieldType.Keyword)
  private String slug;

  @Field(type = FieldType.Keyword)
  private String categoryId;

  @Field(type = FieldType.Keyword)
  private String cityCode;

  @Field(type = FieldType.Text, analyzer = "standard")
  private String nameVi;

  @Field(type = FieldType.Text, analyzer = "standard")
  private String nameEn;

  @Field(type = FieldType.Keyword)
  private String bannerUrl;

  @Field(type = FieldType.Long)
  private Long minPrice;

  @Field(type = FieldType.Long)
  private Long maxPrice;

  @Field(type = FieldType.Boolean)
  private boolean salePaused;

  @Field(type = FieldType.Boolean)
  private boolean featured;

  @Field(type = FieldType.Date, format = DateFormat.date_optional_time)
  private List<Instant> sessionStartsAt;

  @Field(type = FieldType.Date, format = DateFormat.date_optional_time)
  private Instant updatedAt;
}
