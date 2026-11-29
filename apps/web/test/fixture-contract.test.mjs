import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  cancellationQuoteApiSchema,
  orderCancellationApiSchema,
} from "../src/types/cancellation-api.ts";
import {
  attendeeExportApiSchema,
  attendeePageApiSchema,
} from "../src/types/org-attendees-api.ts";
import {
  dashboardGmvApiSchema,
  dashboardSummaryApiSchema,
  dashboardTopEventsApiSchema,
  debtDetailApiSchema,
  debtPageApiSchema,
  refundBatchProgressApiSchema,
  settlementDetailApiSchema,
  settlementExportApiSchema,
  settlementPageApiSchema,
} from "../src/types/admin-api.ts";
import {
  catalogEventApiSchema,
  catalogTicketTypeApiSchema,
  checkinStatsApiSchema,
  overviewReportApiSchema,
  salesDailyApiSchema,
} from "../src/types/org-reports-api.ts";

function load(name) {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
}

const fixtures = [
  ["cancellation-quote", cancellationQuoteApiSchema],
  ["order-cancellation", orderCancellationApiSchema],
  ["attendee-page", attendeePageApiSchema],
  ["attendee-export", attendeeExportApiSchema],
  ["catalog-event", catalogEventApiSchema],
  ["catalog-ticket-types", catalogTicketTypeApiSchema.array()],
  ["overview-report", overviewReportApiSchema],
  ["sales-daily", salesDailyApiSchema],
  ["checkin-stats", checkinStatsApiSchema],
  ["dashboard-summary", dashboardSummaryApiSchema],
  ["dashboard-gmv", dashboardGmvApiSchema],
  ["dashboard-top-events", dashboardTopEventsApiSchema],
  ["settlement-page", settlementPageApiSchema],
  ["settlement-detail", settlementDetailApiSchema],
  ["settlement-export", settlementExportApiSchema],
  ["debt-page", debtPageApiSchema],
  ["debt-detail", debtDetailApiSchema],
  ["refund-batch", refundBatchProgressApiSchema],
];

test("every captured fixture satisfies the contract the app reads", () => {
  for (const [name, schema] of fixtures) {
    const result = schema.safeParse(load(name));
    const detail = result.success
      ? ""
      : `${result.error.issues[0]?.path.join(".")} ${result.error.issues[0]?.message}`;
    assert.equal(result.success, true, `${name}: ${detail}`);
  }
});

test("a page whose ticketClasses stopped being names is refused", () => {
  const page = load("attendee-page");
  const broken = {
    ...page,
    ticketClasses: [{ id: "class-vip", name: { vi: "VIP", en: "VIP" } }],
  };
  assert.equal(attendeePageApiSchema.safeParse(broken).success, false);
});

test("a price sent as a string is refused", () => {
  const types = load("catalog-ticket-types");
  const broken = types.map((ticketType) => ({ ...ticketType, price: "600000" }));
  assert.equal(catalogTicketTypeApiSchema.array().safeParse(broken).success, false);
});

test("a settlement amount sent as a string is refused", () => {
  const page = load("settlement-page");
  const broken = {
    ...page,
    content: [{ ...page.content[0], orgNetAmount: "13775000000" }],
  };
  assert.equal(settlementPageApiSchema.safeParse(broken).success, false);
});

test("an unknown refund item status is refused", () => {
  const batch = load("refund-batch");
  const broken = {
    ...batch,
    items: [{ ...batch.items[0], status: "REFUNDED" }],
  };
  assert.equal(refundBatchProgressApiSchema.safeParse(broken).success, false);
});
