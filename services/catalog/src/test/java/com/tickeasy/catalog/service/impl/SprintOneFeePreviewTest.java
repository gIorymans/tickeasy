package com.tickeasy.catalog.service.impl;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.dto.event.FeePreviewResponse.Breakdown;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.catalog.model.entity.PlatformConfig;
import com.tickeasy.catalog.repository.PlatformConfigRepository;
import com.tickeasy.catalog.service.support.EventAccessLoader;
import com.tickeasy.common.enums.FeeSource;
import com.tickeasy.common.enums.PriceTierType;
import com.tickeasy.common.exception.ErrorCode;
import java.lang.reflect.Proxy;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.bson.types.ObjectId;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

/** Compact sprint 1 fee suite; expected amounts are independent, precomputed VND examples. */
class SprintOneFeePreviewTest {
  private Event event;
  private PlatformConfig config;
  private final EventAccessLoader loader =
      new EventAccessLoader(null, null) {
        @Override
        public Event loadForManager(UUID organizationId, UUID actorId, UUID eventId) {
          return event;
        }
      };
  private final PlatformConfigRepository configs =
      (PlatformConfigRepository)
          Proxy.newProxyInstance(
              PlatformConfigRepository.class.getClassLoader(),
              new Class<?>[] {PlatformConfigRepository.class},
              (proxy, method, args) -> {
                if ("findByKey".equals(method.getName()) && "FINANCE_DEFAULTS".equals(args[0])) {
                  return Optional.ofNullable(config);
                }
                return Optional.empty();
              });
  private final FeePreviewServiceImpl service = new FeePreviewServiceImpl(loader, configs);

  @BeforeEach
  void setUp() {
    event = Event.builder().ticketClasses(List.of(ticket(500000L))).build();
    config = PlatformConfig.builder().defaultFeeRateBp(500).gatewayPaymentFeeRateBp(200).build();
  }

  @ParameterizedTest
  @CsvSource({
    "500000, 500, 200, 25000, 10000, 465000",
    "0, 500, 500, 0, 0, 0",
    "5000000000, 500, 200, 250000000, 100000000, 4650000000"
  })
  void f01ToF04CalculateSeparateFeesAndNet(
      long price, int platformBp, int gatewayBp, long platform, long gateway, long net) {
    event.setTicketClasses(List.of(ticket(price)));
    config.setDefaultFeeRateBp(platformBp);
    config.setGatewayPaymentFeeRateBp(gatewayBp);
    var response = preview();
    assertThat(response.currency()).isEqualTo("VND");
    assertThat(response.platformFeeRateBp()).isEqualTo(platformBp);
    assertThat(response.gatewayPaymentFeeRateBp()).isEqualTo(gatewayBp);
    assertThat(response.ticketTypes().getFirst().listPrice())
        .isEqualTo(new Breakdown(price, platform, gateway, net));
  }

  @Test
  void f05RoundListPriceAndEachTierSeparatelyHalfUp() {
    var ticket = ticket(15L);
    ticket.setPriceTiers(
        List.of(
            Event.PriceTier.builder()
                .id(new ObjectId())
                .type(PriceTierType.QUANTITY)
                .price(5L)
                .quantity(10)
                .build()));
    event.setTicketClasses(List.of(ticket));
    config.setDefaultFeeRateBp(1000);
    config.setGatewayPaymentFeeRateBp(500);
    var response = preview().ticketTypes().getFirst();
    assertThat(response.listPrice()).isEqualTo(new Breakdown(15, 2, 1, 12));
    assertThat(response.priceTiers()).hasSize(1);
    assertThat(response.priceTiers().getFirst().price()).isEqualTo(new Breakdown(5, 1, 0, 4));
  }

  @Test
  void f06LockedFeeSurvivesDefaultChanges() {
    FeeSource source = FeeSource.EVENT_OVERRIDE;
    event.setFeeLockedAt(Instant.EPOCH);
    event.setFeeRateBp(500);
    event.setFeeSource(source);
    config.setDefaultFeeRateBp(2000);
    var response = preview();
    assertThat(response.platformFeeLocked()).isTrue();
    assertThat(response.platformFeeSource()).isEqualTo(source);
    assertThat(response.platformFeeRateBp()).isEqualTo(500);
    assertThat(response.ticketTypes().getFirst().listPrice().netAmount()).isEqualTo(465000L);
  }

  @Test
  void f07UnapprovedEventDoesNotUseAnUnlockedRate() {
    event.setFeeRateBp(2000);
    var response = preview();
    assertThat(response.platformFeeLocked()).isFalse();
    assertThat(response.platformFeeRateBp()).isEqualTo(500);
    assertThat(response.platformFeeSource()).isEqualTo(FeeSource.PLATFORM_DEFAULT);
  }

  @ParameterizedTest
  @ValueSource(strings = {"config", "gateway"})
  void f08MissingRequiredFinanceConfigurationIsAnExplicitError(String missing) {
    switch (missing) {
      case "config" -> config = null;
      case "gateway" -> config.setGatewayPaymentFeeRateBp(null);
      default -> throw new AssertionError(missing);
    }
    assertThatThrownBy(this::preview)
        .isInstanceOfSatisfying(
            EventException.class,
            error ->
                assertThat(error.getErrorCode())
                    .isEqualTo(ErrorCode.CATALOG_FINANCE_CONFIG_UNAVAILABLE));
  }

  @Test
  void f10MissingTicketClassesAndTiersAreEmptyLists() {
    assertThat(preview().ticketTypes().getFirst().priceTiers()).isEmpty();
    event.setTicketClasses(null);
    assertThat(preview().ticketTypes()).isEmpty();
    event.setTicketClasses(List.of());
    assertThat(preview().ticketTypes()).isEmpty();
  }

  private com.tickeasy.catalog.model.dto.event.FeePreviewResponse preview() {
    return service.preview(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID());
  }

  private Event.TicketClass ticket(long price) {
    return Event.TicketClass.builder()
        .id(java.util.UUID.randomUUID().toString())
        .price(price)
        .build();
  }
}
