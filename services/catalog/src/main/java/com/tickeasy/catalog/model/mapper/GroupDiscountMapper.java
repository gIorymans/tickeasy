package com.tickeasy.catalog.model.mapper;

import com.tickeasy.catalog.model.dto.event.CreateGroupDiscountRequest;
import com.tickeasy.catalog.model.dto.event.GroupDiscountResponse;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.common.enums.DiscountType;
import org.bson.types.ObjectId;
import org.springframework.stereotype.Component;

/** Maps group-discount API models without exposing Mongo types. */
@Component
public class GroupDiscountMapper {
  public Event.GroupDiscount toEntity(CreateGroupDiscountRequest request) {
    return Event.GroupDiscount.builder()
        .id(new ObjectId())
        .minQuantity(request.getMinQuantity())
        .discountType(DiscountType.valueOf(request.getDiscountType()))
        .discountRateBp(request.getDiscountRateBp())
        .discountAmount(request.getDiscountAmount())
        .build();
  }

  public GroupDiscountResponse toResponse(String ticketTypeId, Event.GroupDiscount value) {
    return new GroupDiscountResponse(
        value.getId().toHexString(),
        ticketTypeId,
        value.getMinQuantity(),
        value.getDiscountType(),
        value.getDiscountRateBp(),
        value.getDiscountAmount(),
        "VND");
  }
}
