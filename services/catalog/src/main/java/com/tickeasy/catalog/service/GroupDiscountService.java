package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.event.CreateGroupDiscountRequest;
import com.tickeasy.catalog.model.dto.event.GroupDiscountResponse;
import com.tickeasy.catalog.model.dto.event.PatchGroupDiscountRequest;
import java.util.List;
import java.util.UUID;

/** Manages automatic quantity based group discounts of an unapproved event's ticket types. */
public interface GroupDiscountService {
  /** Lists the group discounts of every ticket type after checking event access. */
  List<GroupDiscountResponse> list(UUID organizationId, UUID actorId, UUID eventId);

  /** Adds the single group discount allowed for a ticket type. */
  GroupDiscountResponse create(
      UUID organizationId, UUID actorId, UUID eventId, CreateGroupDiscountRequest request);

  /** Updates supplied fields of a group discount. */
  GroupDiscountResponse patch(
      UUID organizationId,
      UUID actorId,
      UUID eventId,
      String groupDiscountId,
      PatchGroupDiscountRequest request);

  /** Removes a group discount. */
  void delete(UUID organizationId, UUID actorId, UUID eventId, String groupDiscountId);
}
