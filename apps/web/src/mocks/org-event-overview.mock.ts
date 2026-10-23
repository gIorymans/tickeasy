import { ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import type { OrgEventOverviewDto } from "@/types/org-event-overview";
import { readMockCookie } from "./mock-utils";
import { mockGetOrgEvent } from "./org-workspace.mock";

/** Cookie `tickeasy_mock_overview`: empty, error, loading, live, live-error, or the default sales projection. */
export const MOCK_OVERVIEW_COOKIE = "tickeasy_mock_overview";
const CLASSES = [
  {
    id: "class-vip",
    name: {
      vi: "VIP",
      en: "VIP"
    },
    price: 1_500_000,
    total: 120,
    sold: 120
  },
  {
    id: "class-premium",
    name: {
      vi: "Hạng nhất",
      en: "Premium"
    },
    price: 1_000_000,
    total: 240,
    sold: 222
  },
  {
    id: "class-standard",
    name: {
      vi: "Hạng phổ thông",
      en: "Standard"
    },
    price: 650_000,
    total: 480,
    sold: 312
  },
  {
    id: "class-balcony",
    name: {
      vi: "Ban công",
      en: "Balcony"
    },
    price: 450_000,
    total: 160,
    sold: 96
  },
  {
    id: "class-standing",
    name: {
      vi: "Không đánh số",
      en: "General admission"
    },
    price: 350_000,
    total: 200,
    sold: 70
  },
];
const liveState = new Map<string, { epoch: number; requests: number; scenario: string | null }>();

/** Authorized mock report using database-shaped sales facts and inventory; never bypasses the profile permission check. */
export function mockGetOrgEventOverview(eventId: string): ApiResponse<OrgEventOverviewDto> {
  const event = mockGetOrgEvent(eventId).data;
  const scenario = readMockCookie(MOCK_OVERVIEW_COOKIE);
  const previous = liveState.get(eventId);
  const liveRecord = previous?.scenario === scenario ? previous : {
    epoch: Date.now(),
    requests: 0,
    scenario
  };
  liveState.set(eventId, liveRecord);
  if (scenario === "error" || (scenario === "live-error" && liveRecord.requests++ > 0)) {
    throw new ApiError("ANALYTICS_OVERVIEW_UNAVAILABLE", "Analytics read model is unavailable", 503);
  }
  const empty = scenario === "empty" || [
    "DRAFT",
    "PENDING_APPROVAL",
    "REJECTED",
    "APPROVED"
  ].includes(event.status);
  const live = scenario === "live" || scenario === "live-error";
  const elapsed = live ? Date.now() - liveRecord.epoch : 0;
  const firstStart = new Date(event.sessions[0].starts_at).getTime();
  const reportTime = live ? firstStart - 30 * 60_000 + elapsed : Date.now();
  const inventory = event.sessions.flatMap((session, sessionIndex) => CLASSES.map((ticket, index) => {
    const sold = empty ? 0 : Math.max(0, ticket.sold - (index < 2 ? 0 : sessionIndex * (index + 1) * 12));
    return {
      session_id: session.id,
      ticket_class_id: ticket.id,
      total_quantity: ticket.total,
      tickets_sold: sold,
      gross_amount: sold * ticket.price,
      tickets_refunded: empty ? 0 : index === 2 ? 4 : 0
    };
  }));
  const salesFrom = new Date(firstStart - 16 * 86_400_000).toISOString().slice(0, 10);
  const salesThrough = new Date(Math.max(Date.parse(salesFrom), Math.min(firstStart - 3 * 86_400_000, reportTime))).toISOString().slice(0, 10);
  const dayCount = Math.round((Date.parse(salesThrough) - Date.parse(salesFrom)) / 86_400_000) + 1;
  const activeDays = Array.from({ length: dayCount }, (_, day) => day).filter((day) => day !== 2 && day !== 6);
  const dailySales = CLASSES.flatMap((ticket) => {
    const classRows = inventory.filter((row) => row.ticket_class_id === ticket.id);
    const total = classRows.reduce((sum, row) => sum + row.tickets_sold, 0);
    return activeDays.map((day, index) => {
      const sold = Math.floor(total / activeDays.length) + (index < total % activeDays.length ? 1 : 0);
      return {
        ticket_class_id: ticket.id,
        sales_date: new Date(new Date(`${salesFrom}T00:00:00Z`).getTime() + day * 86_400_000).toISOString().slice(0, 10),
        tickets_sold: sold,
        gross_amount: sold * ticket.price
      };
    });
  });
  return {
    data: {

      event_id: eventId,
      sales_open_at: `${salesFrom}T02:00:00Z`,
      sales_from: salesFrom,
      sales_through: salesThrough,

      server_time: new Date(reportTime).toISOString(),
      updated_at: new Date(reportTime - 60_000).toISOString(),
      currency: "VND",

      ticket_classes: CLASSES.map(({ id, name, price }) => ({
        id,
        name,
        price
      })),
      inventory,
      daily_sales: dailySales,

      sessions: event.sessions.map((session, index) => {
        const startsAt = new Date(session.starts_at).getTime();
        const total = inventory.filter((row) => row.session_id === session.id).reduce((sum, row) => sum + row.tickets_sold - row.tickets_refunded, 0);
        const opened = reportTime >= startsAt - 2 * 60 * 60_000;
        return {
          ...session,
          checkin_opens_at: new Date(startsAt - 2 * 60 * 60_000).toISOString(),
          checkin_closes_at: new Date(startsAt + 60 * 60_000).toISOString(),
          total_tickets: total,
          checked_in_tickets: empty || session.status === "CANCELLED" || !opened ? 0 : live && index === 0 ? Math.min(total, Math.floor(total * .24) + Math.floor(elapsed / 5_000) * Math.ceil(total * .04)) : Math.floor(total * .86),
          updated_at: new Date(reportTime).toISOString()
        };
      }),
    },
    meta: {}
  };
}
