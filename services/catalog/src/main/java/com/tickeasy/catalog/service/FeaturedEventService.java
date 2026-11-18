package com.tickeasy.catalog.service;

import com.tickeasy.catalog.model.dto.featured.FeaturedEventOrderRequest;
import com.tickeasy.catalog.model.dto.featured.FeaturedEventResponse;
import java.util.List;
import java.util.UUID;

/** Platform admin management of the events pinned to the home page. */
public interface FeaturedEventService {

  /** Every pinned event in display order, whatever its current status. */
  List<FeaturedEventResponse> list();

  /** Pins a PUBLISHED event after the last pinned one. */
  FeaturedEventResponse add(UUID eventId, UUID adminId);

  /** Unpins an event. */
  void remove(UUID eventId);

  /** Renumbers every pinned event in the given order inside one transaction. */
  List<FeaturedEventResponse> reorder(FeaturedEventOrderRequest request);
}
