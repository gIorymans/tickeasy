import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  allocate,
  toCheckinStatsDto,
  toOverviewDto,
  toSalesDailyDto,
} from "../src/lib/organization/event-overview-map.ts";
import { overviewReportApiSchema } from "../src/types/org-reports-api.ts";

function load(name) {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
}

const event = load("catalog-event");
const ticketTypes = load("catalog-ticket-types");
const report = load("overview-report");

function overview() {
  return toOverviewDto(event.id, event, ticketTypes, report);
}

test("catalog metadata is merged with analytics sales", () => {
  const dto = overview();
  const catalogIds = ticketTypes.map((ticketType) => ticketType.id);
  const analyticsOnly = report.ticketClasses
    .map((ticketClass) => ticketClass.ticketClassId)
    .filter((id) => !catalogIds.includes(id));
  assert.equal(dto.event_id, event.id);
  const expectedOpen = event.saleStartAt ?? ticketTypes
    .map((ticketType) => ticketType.saleStartAt)
    .filter((value) => value !== null)
    .sort()[0] ?? null;
  assert.equal(dto.sales_open_at, expectedOpen);
  assert.equal(dto.sales_from, report.salesFrom);
  assert.equal(dto.sales_through, report.salesThrough);
  assert.equal(dto.currency, "VND");
  assert.deepEqual(
    dto.ticket_classes.map((ticketClass) => ticketClass.id),
    [...catalogIds, ...analyticsOnly],
  );
  ticketTypes.forEach((ticketType, index) => {
    assert.deepEqual(dto.ticket_classes[index].name, ticketType.name);
    assert.equal(dto.ticket_classes[index].price, ticketType.price ?? 0);
  });
  analyticsOnly.forEach((id) => {
    const row = dto.ticket_classes.find((ticketClass) => ticketClass.id === id);
    assert.equal(row.price, 0, "a class only known to analytics has no price");
  });
  assert.equal(dto.daily_sales.length, report.dailySales.length);
});

test("sessions drop orphans and fill the check-in window", () => {
  const dto = overview();
  const visible = report.sessions.filter((session) => session.startsAt !== null);
  assert.equal(dto.sessions.length, visible.length);
  visible.forEach((session, index) => {
    const mapped = dto.sessions[index];
    assert.equal(mapped.id, session.sessionId);
    assert.equal(mapped.starts_at, session.startsAt);
    assert.equal(mapped.status, session.status === "CANCELLED" || session.status === "COMPLETED" ? session.status : "SCHEDULED");
    assert.equal(mapped.checkin_opens_at, session.checkinOpensAt ?? session.startsAt);
    assert.equal(
      mapped.checkin_closes_at,
      session.checkinClosesAt ?? session.endsAt ?? session.startsAt,
    );
    assert.equal(mapped.updated_at, session.updatedAt ?? report.updatedAt);
  });
});

test("inventory keeps every analytics total and integer money", () => {
  const dto = overview();
  for (const row of dto.inventory) {
    assert.ok(Number.isInteger(row.tickets_sold), `sold of ${row.ticket_class_id}`);
    assert.ok(Number.isInteger(row.gross_amount), `gross of ${row.ticket_class_id}`);
    assert.ok(Number.isInteger(row.tickets_refunded), `refunded of ${row.ticket_class_id}`);
    assert.ok(Number.isInteger(row.total_quantity), `quantity of ${row.ticket_class_id}`);
  }
  report.ticketClasses.forEach((ticketClass) => {
    const rows = dto.inventory.filter((row) => row.ticket_class_id === ticketClass.ticketClassId);
    assert.equal(
      rows.reduce((sum, row) => sum + row.tickets_sold, 0),
      ticketClass.ticketsSold,
      `sold of ${ticketClass.ticketClassName}`,
    );
    assert.equal(
      rows.reduce((sum, row) => sum + row.gross_amount, 0),
      ticketClass.grossAmount,
      `gross of ${ticketClass.ticketClassName}`,
    );
    assert.equal(
      rows.reduce((sum, row) => sum + row.tickets_refunded, 0),
      ticketClass.ticketsRefunded,
      `refunded of ${ticketClass.ticketClassName}`,
    );
  });
  ticketTypes.forEach((ticketType) => {
    const rows = dto.inventory.filter((row) => row.ticket_class_id === ticketType.id);
    if (rows.length === 0) return;
    assert.equal(rows.length, dto.sessions.length);
    rows.forEach((row) => assert.equal(row.total_quantity, ticketType.totalQuantity ?? 0));
  });
});

test("allocation keeps the total for any weights", () => {
  assert.deepEqual(allocate(10, [0, 0]), [10, 0]);
  assert.deepEqual(allocate(5, [1, 1, 1]), [2, 2, 1]);
  assert.deepEqual(allocate(0, [1, 2]), [0, 0]);
  for (const total of [0, 1, 7, 100, 999, 1200000]) {
    const parts = allocate(total, [3, 1, 0]);
    assert.equal(parts.reduce((sum, value) => sum + value, 0), total);
    assert.ok(parts.every((value) => Number.isInteger(value)));
  }
});

test("sales daily and check-in stats map their own payloads", () => {
  const api = load("sales-daily");
  const daily = toSalesDailyDto(api);
  assert.equal(daily.total_tickets_sold, api.totalTicketsSold);
  assert.equal(daily.total_net_amount, api.totalNetAmount);
  assert.equal(daily.items.length, api.items.length);
  if (api.items.length > 0) {
    assert.equal(daily.items[0].net_amount, api.items[0].netAmount);
  }
  const statsApi = load("checkin-stats");
  const stats = toCheckinStatsDto(statsApi, "2026-11-29T09:00:00Z");
  const visible = statsApi.sessions.filter((session) => session.startsAt !== null);
  assert.equal(stats.total_tickets, statsApi.totalTickets);
  assert.equal(stats.sessions.length, visible.length);
  if (visible.length > 0) {
    assert.equal(stats.sessions[0].checkin_opens_at, visible[0].checkinOpensAt ?? visible[0].startsAt);
    assert.equal(stats.sessions[0].updated_at, visible[0].updatedAt ?? "2026-11-29T09:00:00Z");
  }
});

test("the overview contract rejects a missing daily sale amount", () => {
  const broken = {
    ...report,
    dailySales: [{ ...report.dailySales[0], grossAmount: null }],
  };
  assert.equal(overviewReportApiSchema.safeParse(broken).success, false);
});
