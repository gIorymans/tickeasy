import type { ApiResponse } from "@/lib/api/types";
import {
  DASHBOARD_DAILY_MAX_DAYS,
  parseDay,
  previousRange,
  rangeLength,
  shiftDay,
  type DayRange,
} from "@/lib/admin/dashboard-period";
import type { DashboardGmvPointDto, DashboardOverviewDto, DashboardPeriod, DashboardTopEventDto } from "@/types/admin";
import { listMockEventSummaries } from "./catalog.mock";
import { mockEventOrganizerName } from "./event-detail.mock";
import { withMockLatency } from "./mock-utils";
import { assertMockSession } from "./session.mock";

/**
 * Mock of the platform dashboard (TASK 20). Every figure is a pure function of the day, so the
 * same day always shows the same numbers and a period's totals always equal the sum of its line.
 */

const LAUNCH_DAY = "2025-03-01";
const AVERAGE_TICKET_PRICE = 640_000;
const PLATFORM_FEE_SHARE = 0.048;
const REFUND_SHARE = 0.017;
const TOP_EVENT_COUNT = 10;

/** Stable pseudo-random number in [0, 1) from a text. */
function noise(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index += 1) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) % 10_000) / 10_000;
}

function daysSinceLaunch(day: string): number {
  return rangeLength({ from: LAUNCH_DAY, to: day }) - 1;
}

/** GMV of one day: grows with time, peaks on weekends, varies a little day to day. */
function dailyGmv(day: string): number {
  const date = parseDay(day);
  if (!date || day < LAUNCH_DAY) return 0;
  const growth = 1 + daysSinceLaunch(day) / 420;
  const weekday = date.getDay();
  const weekend = weekday === 0 || weekday === 6 ? 1.55 : weekday === 5 ? 1.25 : 1;
  const amount = 520_000_000 * growth * weekend * (0.8 + noise(day) * 0.4);
  return Math.round(amount / 1_000) * 1_000;
}

const dailyTickets = (day: string) => Math.round(dailyGmv(day) / (AVERAGE_TICKET_PRICE * (0.9 + noise(`t${day}`) * 0.2)));

function daysOf(range: DayRange): string[] {
  return Array.from({ length: rangeLength(range) }, (_, index) => shiftDay(range.from, index));
}

const sum = (days: string[], value: (day: string) => number) => days.reduce((total, day) => total + value(day), 0);

/** Organizations active on a day (a snapshot, not a sum). */
const activeOrganizations = (day: string) => (day < LAUNCH_DAY ? 0 : 38 + Math.floor(daysSinceLaunch(day) / 6) + Math.floor(noise(`o${day}`) * 3));
const eventsOnSale = (day: string) => (day < LAUNCH_DAY ? 0 : 22 + Math.floor(daysSinceLaunch(day) / 11) + Math.floor(noise(`e${day}`) * 9));

function series(range: DayRange, previous: DayRange): { bucket: "DAY" | "WEEK"; points: DashboardGmvPointDto[] } {
  const days = daysOf(range);
  const previousDays = daysOf(previous);
  const size = days.length > DASHBOARD_DAILY_MAX_DAYS ? 7 : 1;
  const points: DashboardGmvPointDto[] = [];
  for (let start = 0; start < days.length; start += size) {
    const bucket = days.slice(start, start + size);
    const previousBucket = previousDays.slice(start, start + size);
    points.push({
      date: bucket[0] ?? range.from,
      previous_date: previousBucket[0] ?? previous.from,
      gmv: sum(bucket, dailyGmv),
      previous_gmv: sum(previousBucket, dailyGmv),
    });
  }
  return { bucket: size === 1 ? "DAY" : "WEEK", points };
}

function topEvents(range: DayRange, totalGmv: number): DashboardTopEventDto[] {
  const events = listMockEventSummaries();
  // Each event takes a share of the period's GMV; a few events dominate, as on a real marketplace.
  const weights = events.map((event) => Math.pow(noise(`${event.id}${range.from}`) + 0.05, 3));
  const weightTotal = weights.reduce((total, weight) => total + weight, 0) || 1;
  return events
    .map((event, index) => {
      const gmv = Math.round(((totalGmv * (weights[index] ?? 0)) / weightTotal) / 1_000) * 1_000;
      return {
        id: event.id,
        name: { ...event.name },
        organization_name: mockEventOrganizerName(event.slug),
        gmv,
        tickets_sold: Math.round(gmv / Math.max(event.min_price, 150_000) / 1.6),
        platform_fee: Math.round(gmv * PLATFORM_FEE_SHARE),
      };
    })
    .filter((event) => event.gmv > 0)
    .sort((a, b) => b.gmv - a.gmv)
    .slice(0, TOP_EVENT_COUNT);
}

/** Mock of `GET /api/v1/admin/dashboard?from&to&period`. */
export function mockGetDashboardOverview(period: DashboardPeriod, range: DayRange, signal?: AbortSignal): Promise<ApiResponse<DashboardOverviewDto>> {
  assertMockSession();
  return withMockLatency(
    () => {
      const previous = previousRange(period, range);
      const days = daysOf(range);
      const previousDays = daysOf(previous);
      const gmv = { current: sum(days, dailyGmv), previous: sum(previousDays, dailyGmv) };
      const tickets = { current: sum(days, dailyTickets), previous: sum(previousDays, dailyTickets) };
      const { bucket, points } = series(range, previous);
      return {
        data: {
          range,
          previous_range: previous,
          bucket,
          metrics: {
            gmv,
            active_organizations: { current: activeOrganizations(range.to), previous: activeOrganizations(previous.to) },
            events_on_sale: { current: eventsOnSale(range.to), previous: eventsOnSale(previous.to) },
            tickets_sold: tickets,
            platform_fee_revenue: {
              current: Math.round(gmv.current * PLATFORM_FEE_SHARE),
              previous: Math.round(gmv.previous * PLATFORM_FEE_SHARE),
            },
            tickets_refunded: {
              current: Math.round(tickets.current * REFUND_SHARE),
              previous: Math.round(tickets.previous * REFUND_SHARE),
            },
          },
          series: points,
          top_events: topEvents(range, gmv.current),
        },
        meta: {},
      };
    },
    signal,
    500,
  );
}
