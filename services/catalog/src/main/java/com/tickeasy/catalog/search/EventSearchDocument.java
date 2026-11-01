package com.tickeasy.catalog.search;

import java.time.Instant;
import java.util.List;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;
import org.springframework.data.annotation.Id;
import org.springframework.data.elasticsearch.annotations.DateFormat;
import org.springframework.data.elasticsearch.annotations.Document;
import org.springframework.data.elasticsearch.annotations.Field;
import org.springframework.data.elasticsearch.annotations.FieldType;
import org.springframework.data.elasticsearch.annotations.Setting;

/**
 * Public search projection; MongoDB remains the source of truth. It carries every field of the
 * public list entry so a search never needs a second lookup. Names use an ASCII-folding analyzer so
 * unaccented Vietnamese input matches accented titles.
 */
@Document(indexName = "#{@catalogSearchProperties.indexName}", createIndex = false)
@Setting(settingPath = "elasticsearch/catalog-event-settings.json")
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class EventSearchDocument {
  @Id private String id;

  @Field(type = FieldType.Keyword)
  private String eventId;

  @Field(type = FieldType.Keyword)
  private String slug;

  @Field(type = FieldType.Keyword)
  private String categoryId;

  @Field(type = FieldType.Keyword, normalizer = "folded_keyword")
  private String categorySlug;

  @Field(type = FieldType.Keyword, index = false)
  private String categoryNameVi;

  @Field(type = FieldType.Keyword, index = false)
  private String categoryNameEn;

  @Field(type = FieldType.Keyword, normalizer = "folded_keyword")
  private String cityCode;

  @Field(type = FieldType.Keyword, index = false)
  private String cityNameVi;

  @Field(type = FieldType.Keyword, index = false)
  private String cityNameEn;

  @Field(type = FieldType.Text, analyzer = "folded_text")
  private String nameVi;

  @Field(type = FieldType.Text, analyzer = "folded_text")
  private String nameEn;

  @Field(type = FieldType.Text, analyzer = "folded_text")
  private String venueNameVi;

  @Field(type = FieldType.Text, analyzer = "folded_text")
  private String venueNameEn;

  @Field(type = FieldType.Keyword, index = false)
  private String bannerUrl;

  @Field(type = FieldType.Long)
  private Long minPrice;

  @Field(type = FieldType.Long)
  private Long maxPrice;

  @Field(type = FieldType.Boolean)
  private boolean salePaused;

  @Field(type = FieldType.Boolean)
  private boolean featured;

  /** Start of every non-cancelled session, used for date-range filters. */
  @Field(type = FieldType.Date, format = DateFormat.date_optional_time)
  private List<Instant> sessionStartsAt;

  /** Earliest session not yet started at projection time; refreshed on every synchronization. */
  @Field(type = FieldType.Date, format = DateFormat.date_optional_time)
  private Instant nextSessionStartsAt;

  @Field(type = FieldType.Date, format = DateFormat.date_optional_time)
  private Instant updatedAt;
}
