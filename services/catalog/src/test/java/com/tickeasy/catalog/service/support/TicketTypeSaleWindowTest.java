package com.tickeasy.catalog.service.support;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tickeasy.catalog.exception.EventException;
import com.tickeasy.catalog.model.entity.Event;
import com.tickeasy.common.exception.ErrorCode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

/** Ticket types have no sale window of their own: they always carry the event's. */
class TicketTypeSaleWindowTest {
  private static final Instant START = Instant.parse("2026-12-01T00:00:00Z");
  private static final Instant END = Instant.parse("2026-12-20T00:00:00Z");

  @Test
  void newTicketTypeTakesTheEventWindowWhateverTheClientSent() {
    Event event = Event.builder().saleStartAt(START).saleEndAt(END).build();
    Event.TicketClass ticket =
        Event.TicketClass.builder()
            .saleStartAt(Instant.parse("2026-01-01T00:00:00Z"))
            .saleEndAt(Instant.parse("2027-01-01T00:00:00Z"))
            .build();

    TicketTypeRules.inheritSaleWindow(ticket, event);

    assertThat(ticket.getSaleStartAt()).isEqualTo(START);
    assertThat(ticket.getSaleEndAt()).isEqualTo(END);
  }

  @Test
  void perOrderCapIsTheQuantitySoOnlyTheAccountLimitBinds() {
    Event.TicketClass ticket =
        Event.TicketClass.builder().totalQuantity(500).maxPerOrder(2).build();

    TicketTypeRules.derivePerOrderCap(ticket, null);

    assertThat(ticket.getMaxPerOrder()).isEqualTo(500);
  }

  @Test
  void perOrderCapFollowsTheOrganizerAccountLimit() {
    Event.TicketClass ticket = Event.TicketClass.builder().totalQuantity(500).build();

    TicketTypeRules.derivePerOrderCap(ticket, 6);

    assertThat(ticket.getMaxPerOrder()).isEqualTo(6);
  }

  @Test
  void draftWithoutWindowLeavesTheTicketTypeWithoutOne() {
    Event.TicketClass ticket = Event.TicketClass.builder().saleStartAt(START).build();

    TicketTypeRules.inheritSaleWindow(ticket, Event.builder().build());

    assertThat(ticket.getSaleStartAt()).isNull();
    assertThat(ticket.getSaleEndAt()).isNull();
  }

  @Test
  void changingTheEventWindowMovesEveryTicketType() {
    List<Event.TicketClass> classes =
        new ArrayList<>(
            List.of(Event.TicketClass.builder().build(), Event.TicketClass.builder().build()));

    List<Event.TicketClass> updated = TicketTypeRules.withSaleWindow(classes, START, END);

    assertThat(updated)
        .allSatisfy(
            ticket -> {
              assertThat(ticket.getSaleStartAt()).isEqualTo(START);
              assertThat(ticket.getSaleEndAt()).isEqualTo(END);
            });
  }

  @Test
  void eventWindowCannotLeaveATimedPriceTierOutside() {
    Event.PriceTier earlyBird =
        Event.PriceTier.builder()
            .startsAt(Instant.parse("2026-11-20T00:00:00Z"))
            .endsAt(Instant.parse("2026-12-05T00:00:00Z"))
            .build();
    Event.TicketClass ticket =
        Event.TicketClass.builder().priceTiers(new ArrayList<>(List.of(earlyBird))).build();

    assertThatThrownBy(() -> TicketTypeRules.withSaleWindow(List.of(ticket), START, END))
        .isInstanceOf(EventException.class)
        .extracting(ex -> ((EventException) ex).getErrorCode())
        .isEqualTo(ErrorCode.CATALOG_PRICE_TIER_TIME_OUTSIDE_SALE_WINDOW);
  }
}
