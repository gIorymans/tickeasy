package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.CreatePriceTierRequest;
import com.tickeasy.catalog.model.dto.event.FeePreviewResponse.Breakdown;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.model.mapper.LocalizedTextMapper;
import com.tickeasy.catalog.model.mapper.TicketTypeMapper;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.catalog.service.support.EventEditPolicy;
import com.tickeasy.catalog.service.support.GuardedEventWriter;
import com.tickeasy.catalog.service.support.TicketTypeRules;
import com.tickeasy.common.enums.DiscountType;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.enums.PriceTierType;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class EventConfigurationRegressionTest {
  private final EventAccessLoader loader = mock(EventAccessLoader.class);
  private final PlatformConfigRepository configs = mock(PlatformConfigRepository.class);

  @Test
  void previewKeepsHalfUpRoundingForListPriceAndEachTier() {
    Event.PriceTier tier =
        Event.PriceTier.builder().id(new ObjectId()).type(PriceTierType.QUANTITY).price(5L).build();
    Event.TicketClass ticket =
        Event.TicketClass.builder().id(new ObjectId()).price(15L).priceTiers(List.of(tier)).build();
    Event event = Event.builder().ticketClasses(List.of(ticket)).build();
    when(loader.loadForManager(any(), any(), any())).thenReturn(event);
    PlatformConfig config =
        PlatformConfig.builder().defaultFeeRateBp(1000).gatewayPaymentFeeRateBp(500).build();
    when(configs.findByKey("FINANCE_DEFAULTS")).thenReturn(Optional.of(config));
    FeePreviewServiceImpl service = new FeePreviewServiceImpl(loader, configs);

    var response = service.preview(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID());
    assertThat(response.platformFeeSource()).isEqualTo(FeeSource.PLATFORM_DEFAULT);
    assertThat(response.platformFeeLocked()).isFalse();
    var ticketFee = response.ticketTypes().getFirst();
    assertThat(ticketFee.listPrice()).isEqualTo(new Breakdown(15, 2, 1, 12));
    assertThat(ticketFee.priceTiers().getFirst().price()).isEqualTo(new Breakdown(5, 1, 0, 4));
  }

  @Test
  void lockedFeeWinsOverChangedPlatformDefaultAndNullTierListStaysEmpty() {
    Event.TicketClass ticket = Event.TicketClass.builder().id(new ObjectId()).price(1000L).build();
    Event event =
        Event.builder()
            .ticketClasses(List.of(ticket))
            .feeLockedAt(Instant.EPOCH)
            .feeRateBp(500)
            .feeSource(FeeSource.PLATFORM_DEFAULT)
            .build();
    when(loader.loadForManager(any(), any(), any())).thenReturn(event);
    PlatformConfig config =
        PlatformConfig.builder().defaultFeeRateBp(2000).gatewayPaymentFeeRateBp(100).build();
    when(configs.findByKey("FINANCE_DEFAULTS")).thenReturn(Optional.of(config));
    var response =
        new FeePreviewServiceImpl(loader, configs)
            .preview(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID());
    assertThat(response.platformFeeLocked()).isTrue();
    assertThat(response.ticketTypes().getFirst().listPrice())
        .isEqualTo(new Breakdown(1000, 50, 10, 940));
    assertThat(response.ticketTypes().getFirst().priceTiers()).isEmpty();
  }

  @ParameterizedTest
  @CsvSource({"999, true", "1000, false", "1001, false"})
  void fixedDiscountMustBeStrictlyBelowOrderValue(long amount, boolean expected) {
    Event.TicketClass ticket = Event.TicketClass.builder().price(500L).maxPerOrder(2).build();
    Event.GroupDiscount discount =
        Event.GroupDiscount.builder()
            .discountType(DiscountType.FIXED_AMOUNT)
            .minQuantity(2)
            .discountAmount(amount)
            .build();
    assertThat(GroupDiscountServiceImpl.fits(ticket, discount)).isEqualTo(expected);
  }

  @Test
  void discountComparisonDoesNotOverflowLongAndStillChecksOrderLimit() {
    Event.TicketClass ticket =
        Event.TicketClass.builder().price(Long.MAX_VALUE).maxPerOrder(2).build();
    Event.GroupDiscount discount =
        Event.GroupDiscount.builder()
            .discountType(DiscountType.FIXED_AMOUNT)
            .minQuantity(2)
            .discountAmount(Long.MAX_VALUE)
            .build();
    assertThat(GroupDiscountServiceImpl.fits(ticket, discount)).isTrue();
    discount.setMinQuantity(3);
    assertThat(GroupDiscountServiceImpl.fits(ticket, discount)).isFalse();
  }

  @ParameterizedTest
  @CsvSource({
    "TIME, 1000, 1, CATALOG_PRICE_TIER_PRICE_NOT_DISCOUNTED",
    "TIME, 900, -1, CATALOG_PRICE_TIER_TIME_OUTSIDE_SALE_WINDOW",
    "TIME, 900, 0, CATALOG_PRICE_TIER_TIME_WINDOW_INVALID",
    "QUANTITY, 900, 11, CATALOG_PRICE_TIER_QUANTITY_EXCEEDS_TOTAL"
  })
  void invalidPriceTierRetainsErrorAndNeverReachesWriter(
      String type, long price, int boundary, ErrorCode expected) {
    ObjectId ticketId = new ObjectId();
    Instant start = Instant.parse("2026-10-30T10:00:00Z");
    Event.TicketClass ticket =
        Event.TicketClass.builder()
            .id(ticketId)
            .price(1000L)
            .totalQuantity(10)
            .saleStartAt(start)
            .saleEndAt(start.plusSeconds(3600))
            .build();
    Event event = Event.builder().ticketClasses(List.of(ticket)).build();
    when(loader.load(any(), any(), any(), anyBoolean())).thenReturn(event);
    GuardedEventWriter writer = mock(GuardedEventWriter.class);
    TicketTypeServiceImpl service =
        new TicketTypeServiceImpl(
            loader,
            mock(EventEditPolicy.class),
            writer,
            mock(TicketTypeRules.class),
            new TicketTypeMapper(new LocalizedTextMapper()));
    CreatePriceTierRequest request = new CreatePriceTierRequest();
    request.setType(type);
    request.setPrice(price);
    if (type.equals("TIME")) {
      request.setStartsAt(start.plusSeconds(boundary));
      request.setEndsAt(boundary == 0 ? start : start.plusSeconds(10));
    } else {
      request.setQuantity(boundary);
    }
    assertThatThrownBy(
            () ->
                service.createTier(
                    UUID.randomUUID(),
                    UUID.randomUUID(),
                    UUID.randomUUID(),
                    ticketId.toHexString(),
                    request))
        .isInstanceOfSatisfying(
            EventException.class, error -> assertThat(error.getErrorCode()).isEqualTo(expected));
    verifyNoInteractions(writer);
  }
}
