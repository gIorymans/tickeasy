package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.CreateGroupDiscountRequest;
import com.tickeasy.catalog.model.dto.event.CreatePriceTierRequest;
import com.tickeasy.catalog.model.dto.event.PatchPriceTierRequest;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.mapper.GroupDiscountMapper;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.catalog.model.mapper.TicketTypeMapper;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.EventEditPolicy;
import com.tickeasy.catalog.service.support.GuardedEventWriter;
import com.tickeasy.catalog.service.support.TicketTypeRules;
import com.tickeasy.common.enums.EventStatus;
import com.tickeasy.common.enums.PriceTierType;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** Compact sprint 1 configuration suite; runtime price selection has no production entry point. */
class SprintOnePromotionTest {
  private static final UUID ORG = UUID.randomUUID();
  private static final UUID ACTOR = UUID.randomUUID();
  private static final UUID ID = UUID.randomUUID();
  private static final Instant START = Instant.parse("2027-01-01T00:00:00Z");
  private final EventAccessLoader loader = mock(EventAccessLoader.class);
  private final GuardedEventWriter writer = mock(GuardedEventWriter.class);
  private final TicketTypeServiceImpl tiers =
      new TicketTypeServiceImpl(
          loader,
          new EventEditPolicy(),
          writer,
          mock(TicketTypeRules.class),
          new TicketTypeMapper(new LocalizedTextMapper()));
  private final GroupDiscountServiceImpl groups =
      new GroupDiscountServiceImpl(
          loader, new EventEditPolicy(), writer, new GroupDiscountMapper());
  private Event.TicketClass ticket;
  private Event event;

  @BeforeEach
  void setUp() {
    ticket =
        Event.TicketClass.builder()
            .id(new ObjectId())
            .price(500L)
            .totalQuantity(100)
            .maxPerOrder(4)
            .saleStartAt(START)
            .saleEndAt(START.plusSeconds(1000))
            .build();
    event = Event.builder().id(ID).status(EventStatus.DRAFT).ticketClasses(List.of(ticket)).build();
    when(loader.load(any(), any(), any(), anyBoolean())).thenReturn(event);
  }

  @ParameterizedTest
  @CsvSource({"50,150", "150,250"})
  void p01RejectOverlappingTimeTiersWithoutWriting(int from, int to) {
    ticket.setPriceTiers(List.of(timeTier(100, 200)));
    assertThatThrownBy(() -> create(timeRequest(from, to)))
        .isInstanceOfSatisfying(
            EventException.class,
            error ->
                assertThat(error.getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_PRICE_TIER_TIME_OVERLAP));
    verifyNoInteractions(writer);
  }

  @Test
  void p02PatchCannotMoveATierIntoAnotherTimeWindow() throws Exception {
    int from = 150;
    int to = 250;
    Event.PriceTier existing = timeTier(100, 200);
    Event.PriceTier moving = timeTier(300, 400);
    ticket.setPriceTiers(List.of(existing, moving));
    PatchPriceTierRequest patch =
        new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .readValue(
                "{\"startsAt\":\"%s\",\"endsAt\":\"%s\"}"
                    .formatted(START.plusSeconds(from), START.plusSeconds(to)),
                PatchPriceTierRequest.class);
    assertThatThrownBy(
            () ->
                tiers.patchTier(
                    ORG,
                    ACTOR,
                    ID,
                    ticket.getId().toHexString(),
                    moving.getId().toHexString(),
                    patch))
        .isInstanceOfSatisfying(
            EventException.class,
            error ->
                assertThat(error.getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_PRICE_TIER_TIME_OVERLAP));
    verifyNoInteractions(writer);
  }

  @Test
  void p02SwitchingQuantityToTimeAlsoChecksOtherTimeTiers() throws Exception {
    Event.PriceTier changing =
        Event.PriceTier.builder()
            .id(new ObjectId())
            .type(PriceTierType.QUANTITY)
            .price(400L)
            .quantity(10)
            .build();
    ticket.setPriceTiers(List.of(timeTier(100, 200), changing));
    var patch =
        new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .readValue(
                "{\"type\":\"TIME\",\"startsAt\":\"%s\",\"endsAt\":\"%s\"}"
                    .formatted(START.plusSeconds(150), START.plusSeconds(250)),
                PatchPriceTierRequest.class);
    assertThatThrownBy(
            () ->
                tiers.patchTier(
                    ORG,
                    ACTOR,
                    ID,
                    ticket.getId().toHexString(),
                    changing.getId().toHexString(),
                    patch))
        .isInstanceOfSatisfying(
            EventException.class,
            error ->
                assertThat(error.getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_PRICE_TIER_TIME_OVERLAP));
    verifyNoInteractions(writer);
  }

  @Test
  void p03PatchMustNotTreatItsOwnWindowAsAnOverlap() throws Exception {
    Event.PriceTier existing = timeTier(100, 200);
    ticket.setPriceTiers(List.of(existing));
    PatchPriceTierRequest patch =
        new ObjectMapper().readValue("{\"price\":300}", PatchPriceTierRequest.class);
    var response =
        tiers.patchTier(
            ORG, ACTOR, ID, ticket.getId().toHexString(), existing.getId().toHexString(), patch);
    assertThat(response.price()).isEqualTo(300L);
    verify(writer).updateTicketClasses(event, event.getTicketClasses());
  }

  @Test
  void p03CreateAllowsTouchingHalfOpenWindows() {
    int from = 200;
    int to = 300;
    ticket.setPriceTiers(List.of(timeTier(100, 200)));
    assertThat(create(timeRequest(from, to)).startsAt()).isEqualTo(START.plusSeconds(from));
    verify(writer).updateTicketClasses(event, event.getTicketClasses());
  }

  @Test
  void p03PatchAllowsTouchingHalfOpenWindows() throws Exception {
    int from = 200;
    int to = 300;
    Event.PriceTier moving = timeTier(400, 500);
    ticket.setPriceTiers(List.of(timeTier(100, 200), moving));
    var patch =
        new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .readValue(
                "{\"startsAt\":\"%s\",\"endsAt\":\"%s\"}"
                    .formatted(START.plusSeconds(from), START.plusSeconds(to)),
                PatchPriceTierRequest.class);
    var response =
        tiers.patchTier(
            ORG, ACTOR, ID, ticket.getId().toHexString(), moving.getId().toHexString(), patch);
    assertThat(response.startsAt()).isEqualTo(START.plusSeconds(from));
    assertThat(response.endsAt()).isEqualTo(START.plusSeconds(to));
    verify(writer).updateTicketClasses(event, event.getTicketClasses());
  }

  @Test
  void p04RejectInvalidTimeWindows() {
    int from = 200;
    int to = 100;
    ErrorCode expected = ErrorCode.CATALOG_PRICE_TIER_TIME_WINDOW_INVALID;
    assertThatThrownBy(() -> create(timeRequest(from, to)))
        .isInstanceOfSatisfying(
            EventException.class, error -> assertThat(error.getErrorCode()).isEqualTo(expected));
    verifyNoInteractions(writer);
  }

  @Test
  void p05RejectQuantityAboveTotalCapacity() {
    var request = new CreatePriceTierRequest();
    request.setType("QUANTITY");
    request.setPrice(400L);
    request.setQuantity(101);
    assertThatThrownBy(() -> create(request))
        .isInstanceOfSatisfying(
            EventException.class,
            error ->
                assertThat(error.getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_PRICE_TIER_QUANTITY_EXCEEDS_TOTAL));
    verifyNoInteractions(writer);
  }

  @Test
  void p06RejectUnreachableGroupThreshold() {
    var request = percentageRequest();
    request.setMinQuantity(5);
    assertThatThrownBy(() -> groups.create(ORG, ACTOR, ID, request))
        .isInstanceOfSatisfying(
            EventException.class,
            error ->
                assertThat(error.getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_GROUP_DISCOUNT_MIN_QUANTITY_EXCEEDS_ORDER_LIMIT));
    verifyNoInteractions(writer);
  }

  @Test
  void p07FixedDiscountCannotEqualTheMinimumOrderValue() {
    var request = percentageRequest();
    request.setDiscountType("FIXED_AMOUNT");
    request.setDiscountRateBp(null);
    request.setDiscountAmount(2000L);
    assertThatThrownBy(() -> groups.create(ORG, ACTOR, ID, request))
        .isInstanceOfSatisfying(
            EventException.class,
            error ->
                assertThat(error.getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_GROUP_DISCOUNT_AMOUNT_EXCEEDS_ORDER_VALUE));
    verifyNoInteractions(writer);
  }

  @Test
  void p12DiscountComparisonDoesNotOverflowLong() {
    Event.TicketClass large =
        Event.TicketClass.builder().price(Long.MAX_VALUE).maxPerOrder(2).build();
    Event.GroupDiscount discount =
        Event.GroupDiscount.builder()
            .discountType(com.tickeasy.common.enums.DiscountType.FIXED_AMOUNT)
            .minQuantity(2)
            .discountAmount(Long.MAX_VALUE)
            .build();
    assertThat(GroupDiscountServiceImpl.fits(large, discount)).isTrue();
  }

  private com.tickeasy.catalog.model.dto.event.TicketTypeResponse.PriceTierResponse create(
      CreatePriceTierRequest request) {
    return tiers.createTier(ORG, ACTOR, ID, ticket.getId().toHexString(), request);
  }

  private Event.PriceTier timeTier(int from, int to) {
    return Event.PriceTier.builder()
        .id(new ObjectId())
        .type(PriceTierType.TIME)
        .price(400L)
        .startsAt(START.plusSeconds(from))
        .endsAt(START.plusSeconds(to))
        .build();
  }

  private CreatePriceTierRequest timeRequest(int from, int to) {
    var request = new CreatePriceTierRequest();
    request.setType("TIME");
    request.setPrice(400L);
    request.setStartsAt(START.plusSeconds(from));
    request.setEndsAt(START.plusSeconds(to));
    return request;
  }

  private CreateGroupDiscountRequest percentageRequest() {
    var request = new CreateGroupDiscountRequest();
    request.setTicketTypeId(ticket.getId().toHexString());
    request.setMinQuantity(4);
    request.setDiscountType("PERCENTAGE");
    request.setDiscountRateBp(1000);
    return request;
  }
}
