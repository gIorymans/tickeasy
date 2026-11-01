package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.PatchGroupDiscountRequest;
import com.tickeasy.catalog.model.dto.event.PatchPriceTierRequest;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.mapper.GroupDiscountMapper;
import com.tickeasy.catalog.model.mapper.TicketTypeMapper;
import com.tickeasy.catalog.repository.SeatMapRepository;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.EventEditPolicy;
import com.tickeasy.catalog.service.support.GuardedEventWriter;
import com.tickeasy.catalog.service.support.TicketTypeRules;
import com.tickeasy.common.enums.DiscountType;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.PriceTierType;
import com.tickeasy.common.enums.SeatType;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/** Contract changes made for the event creator and the promotions tab. */
class EventTicketingIntegrationFixesTest {
  private static final UUID ORG = UUID.randomUUID();
  private static final UUID ACTOR = UUID.randomUUID();
  private static final UUID EVENT = UUID.randomUUID();
  private static final Instant SALE_START = Instant.parse("2027-01-01T00:00:00Z");
  private static final Instant SALE_END = Instant.parse("2027-06-01T00:00:00Z");

  private final ObjectMapper json = new ObjectMapper();
  private final EventAccessLoader loader = mock(EventAccessLoader.class);
  private final GuardedEventWriter writer = mock(GuardedEventWriter.class);
  private Event event;

  @BeforeEach
  void setUp() {
    event = new Event();
    event.setId(EVENT);
    event.setStatus(EventStatus.DRAFT);
    when(loader.load(any(), any(), any(), anyBoolean())).thenReturn(event);
  }

  private static Event.TicketClass ticket(String zone) {
    return Event.TicketClass.builder()
        .id(new ObjectId())
        .price(200_000L)
        .totalQuantity(50)
        .seatType(SeatType.GA)
        .zones(List.of(zone))
        .maxPerOrder(4)
        .saleStartAt(SALE_START)
        .saleEndAt(SALE_END)
        .priceTiers(new ArrayList<>())
        .groupDiscounts(new ArrayList<>())
        .build();
  }

  private static Event.GroupDiscount discount() {
    return Event.GroupDiscount.builder()
        .id(new ObjectId())
        .minQuantity(3)
        .discountType(DiscountType.PERCENTAGE)
        .discountRateBp(1000)
        .build();
  }

  private GroupDiscountServiceImpl discounts() {
    return new GroupDiscountServiceImpl(
        loader, new EventEditPolicy(), writer, mock(GroupDiscountMapper.class));
  }

  @Test
  void priceTierPatchSwitchesTypeAndDropsPreviousCondition() throws Exception {
    Event.TicketClass ticket = ticket("GA");
    Event.PriceTier tier =
        Event.PriceTier.builder()
            .id(new ObjectId())
            .type(PriceTierType.QUANTITY)
            .price(150_000L)
            .quantity(10)
            .build();
    ticket.getPriceTiers().add(tier);
    event.setTicketClasses(new ArrayList<>(List.of(ticket)));
    TicketTypeServiceImpl service =
        new TicketTypeServiceImpl(
            loader,
            new EventEditPolicy(),
            writer,
            mock(TicketTypeRules.class),
            mock(TicketTypeMapper.class));
    PatchPriceTierRequest request =
        json.findAndRegisterModules()
            .readValue(
                "{\"type\":\"TIME\",\"startsAt\":\"2027-02-01T00:00:00Z\","
                    + "\"endsAt\":\"2027-03-01T00:00:00Z\"}",
                PatchPriceTierRequest.class);

    service.patchTier(
        ORG, ACTOR, EVENT, ticket.getId().toHexString(), tier.getId().toHexString(), request);

    assertThat(tier.getType()).isEqualTo(PriceTierType.TIME);
    assertThat(tier.getQuantity()).isNull();
    assertThat(tier.getStartsAt()).isNotNull();
  }

  @Test
  void groupDiscountPatchMovesToAnotherTicketType() throws Exception {
    Event.TicketClass source = ticket("GA");
    Event.TicketClass target = ticket("GA");
    Event.GroupDiscount moved = discount();
    source.getGroupDiscounts().add(moved);
    event.setTicketClasses(new ArrayList<>(List.of(source, target)));
    PatchGroupDiscountRequest request =
        json.readValue(
            "{\"ticketTypeId\":\"" + target.getId().toHexString() + "\"}",
            PatchGroupDiscountRequest.class);

    discounts().patch(ORG, ACTOR, EVENT, moved.getId().toHexString(), request);

    assertThat(source.getGroupDiscounts()).isEmpty();
    assertThat(target.getGroupDiscounts()).containsExactly(moved);
  }

  @Test
  void groupDiscountPatchRejectsTicketTypeThatAlreadyHasOne() throws Exception {
    Event.TicketClass source = ticket("GA");
    Event.TicketClass target = ticket("GA");
    Event.GroupDiscount moved = discount();
    source.getGroupDiscounts().add(moved);
    target.getGroupDiscounts().add(discount());
    event.setTicketClasses(new ArrayList<>(List.of(source, target)));
    PatchGroupDiscountRequest request =
        json.readValue(
            "{\"ticketTypeId\":\"" + target.getId().toHexString() + "\"}",
            PatchGroupDiscountRequest.class);

    assertThatThrownBy(
            () -> discounts().patch(ORG, ACTOR, EVENT, moved.getId().toHexString(), request))
        .isInstanceOfSatisfying(
            EventException.class,
            error ->
                assertThat(error.getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_GROUP_DISCOUNT_CONFLICT));
  }

  @Test
  void ticketTypeRulesCheckTheEventsOwnZones() {
    TicketTypeRules rules = new TicketTypeRules(mock(SeatMapRepository.class));
    event.setCustomZones(
        List.of(Event.CustomZone.builder().id("own").name("Own").capacity(50).build()));

    rules.validate(ticket("own"), event);

    assertThatThrownBy(() -> rules.validate(ticket("other"), event))
        .isInstanceOfSatisfying(
            EventException.class,
            error ->
                assertThat(error.getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_TICKET_TYPE_ZONE_NOT_FOUND));
    Event.TicketClass oversized = ticket("own");
    oversized.setTotalQuantity(51);
    oversized.setMaxPerOrder(1);
    assertThatThrownBy(() -> rules.validate(oversized, event))
        .isInstanceOfSatisfying(
            EventException.class,
            error ->
                assertThat(error.getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_TICKET_TYPE_QUANTITY_EXCEEDS_CAPACITY));
  }
}
