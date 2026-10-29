package com.tickeasy.catalog.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.tickeasy.catalog.model.dto.event.GroupDiscountResponse;
import java.util.List;

/** Manages automatic quantity based group discounts of an unapproved event's ticket types. */
public interface GroupDiscountService {
  /** Lists the group discounts of every ticket type after checking event access. */
  List<GroupDiscountResponse> list(String org, String eventId);

  /** Adds the single group discount allowed for a ticket type. */
  GroupDiscountResponse create(String org, String eventId, JsonNode body);

  /** Updates supplied fields of a group discount. */
  GroupDiscountResponse patch(String org, String eventId, String groupDiscountId, JsonNode body);

  /** Removes a group discount. */
  void delete(String org, String eventId, String groupDiscountId);
}
