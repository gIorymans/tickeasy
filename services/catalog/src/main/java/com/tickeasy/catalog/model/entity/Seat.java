package com.tickeasy.catalog.model.entity;

import lombok.*;
import org.bson.types.ObjectId;
import org.springframework.data.annotation.Id;
import org.springframework.data.mongodb.core.mapping.Document;
import org.springframework.data.mongodb.core.mapping.Field;

@Document("seats")
@Getter
@Setter
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class Seat {
  @Id private ObjectId id;

  @Field("seatMapId")
  private ObjectId seatMapId;

  @Field("zoneId")
  private String zoneId;

  @Field("row")
  private String row;

  @Field("col")
  private Integer col;

  @Field("label")
  private String label;

  /** Editor canvas position; absent on seats created before layouts were stored. */
  @Field("x")
  private Integer x;

  @Field("y")
  private Integer y;
}
