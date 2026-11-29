import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { toDashboardOverview } from "../src/lib/admin/dashboard-map.ts";

function load(name) {
  return JSON.parse(readFileSync(new URL(`./fixtures/${name}.json`, import.meta.url), "utf8"));
}

test("period figures come from the summary endpoint", () => {
  const summary = load("dashboard-summary");
  const gmv = load("dashboard-gmv");
  const top = load("dashboard-top-events");
  const view = toDashboardOverview(summary, gmv, top);
  assert.deepEqual(view.range, { from: summary.from, to: summary.to });
  assert.deepEqual(view.previous_range, { from: summary.previousFrom, to: summary.previousTo });
  assert.equal(view.metrics.gmv.current, summary.current.gmv);
  assert.equal(view.metrics.gmv.previous, summary.previous.gmv);
  assert.equal(view.metrics.platform_fee_revenue.current, summary.current.platformFeeRevenue);
  assert.equal(view.metrics.tickets_sold.current, summary.current.ticketsSold);
  assert.equal(view.metrics.tickets_refunded.current, summary.current.ticketsRefunded);
  assert.equal(view.metrics.active_organizations.current, summary.current.newOrganizersCount);
  assert.equal(view.metrics.events_on_sale.current, summary.current.newEventsCount);
});

test("the GMV line keeps the backend days and previous-period pairs", () => {
  const view = toDashboardOverview(
    load("dashboard-summary"),
    load("dashboard-gmv"),
    load("dashboard-top-events"),
  );
  assert.equal(view.bucket, "DAY");
  assert.equal(view.series.length, 2);
  assert.deepEqual(view.series[0], {
    date: "2026-11-01",
    previous_date: "2026-10-03",
    gmv: 420000000,
    previous_gmv: 380000000,
  });
});

test("top events localize both names and keep the organization id", () => {
  const view = toDashboardOverview(
    load("dashboard-summary"),
    load("dashboard-gmv"),
    load("dashboard-top-events"),
  );
  assert.deepEqual(view.top_events[0].name, {
    vi: "Đại nhạc hội mùa đông",
    en: "Winter music gala",
  });
  assert.deepEqual(view.top_events[1].name, {
    vi: "Hội thảo công nghệ",
    en: "Hội thảo công nghệ",
  });
  assert.equal(view.top_events[1].organization_name, "5a2b8c41-3e6f-4d9c-bf10-7c8a2e9d1b33");
  assert.equal(view.top_events[0].platform_fee, 201600000);
});
