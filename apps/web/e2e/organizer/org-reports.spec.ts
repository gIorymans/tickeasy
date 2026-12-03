import { test, expect } from "../fixtures/guard";
import { getAuthStatePath } from "../global-setup";
import { createBffContext } from "../helpers/auth";

interface OrgEventListItem {
  id: string;
  status?: string;
}

interface OverviewPayload {
  eventId: string;
  currency: string;
  salesFrom: string;
  salesThrough: string;
  summary: {
    totalTicketsSold: number;
    totalTicketsRefunded: number;
    grossAmount: number;
    netAmount: number;
  };
  ticketClasses: Array<{
    ticketClassId: string;
    ticketClassName: string | null;
    ticketsSold: number;
    grossAmount: number;
  }>;
  sessions: Array<{
    sessionId: string;
    totalTickets: number;
    checkedInTickets: number;
  }>;
}

async function findPublishedEventWithSales(baseURL: string): Promise<string> {
  const api = await createBffContext(baseURL, getAuthStatePath("org-manager"));
  try {
    const eventsRes = await api.get(
      "/api/dev-gateway/api/v1/organizations/current/events?page=0&size=50",
    );
    expect(eventsRes.status()).toBe(200);
    const eventsBody = (await eventsRes.json()) as {
      data?: { content?: OrgEventListItem[] };
    };
    const published = (eventsBody.data?.content ?? []).filter(
      (event) => event.status === "PUBLISHED",
    );

    for (const candidate of published) {
      const overviewRes = await api.get(
        `/api/dev-gateway/api/v1/organizations/current/events/${candidate.id}/overview`,
      );
      if (overviewRes.status() !== 200) continue;
      const overviewBody = (await overviewRes.json()) as { data?: OverviewPayload };
      if ((overviewBody.data?.summary?.totalTicketsSold ?? 0) > 0) {
        return candidate.id;
      }
    }

    if (published.length > 0) {
      return published[0].id;
    }
    throw new Error("No PUBLISHED event found for E2E Tickeasy Org to verify org-reports.");
  } finally {
    await api.dispose();
  }
}

test.describe("C3 — Organizer event reporting & overview (org-reports)", () => {
  test.use({ storageState: getAuthStatePath("org-manager") });

  let targetEventId = "";

  test.beforeAll(async ({ baseURL }) => {
    targetEventId = await findPublishedEventWithSales(baseURL ?? "http://localhost:3000");
  });

  test("renders live overview stats, ticket class table, chart, sessions, and matches sales-daily/checkin-stats", async ({
    page,
    baseURL,
    guard,
  }) => {
    const overviewPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname ===
          `/api/dev-gateway/api/v1/organizations/current/events/${targetEventId}/overview`,
    );

    await page.goto(`/org/events/${targetEventId}`, {
      waitUntil: "domcontentloaded",
    });

    const overviewRes = await overviewPromise;
    expect(overviewRes.status()).toBe(200);
    const overviewBody = (await overviewRes.json()) as { data?: OverviewPayload };
    const overview = overviewBody.data;
    expect(overview).toBeTruthy();

    // KPI summary cards & sections
    await expect(page.getByText("Vé đã bán", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Doanh thu gộp", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Vé đã hoàn", { exact: true }).first()).toBeVisible();

    await expect(
      page.getByRole("heading", { name: "Bán vé theo hạng" }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Vé bán theo ngày" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Suất diễn" })).toBeVisible();

    // Toggle daily sales chart into table mode and back
    const tableToggle = page.getByRole("button", { name: "Xem dạng bảng" });
    if (await tableToggle.isVisible()) {
      await tableToggle.click();
      await expect(page.getByRole("button", { name: "Xem biểu đồ" })).toBeVisible();
    }

    // Cross-check live sales-daily & checkin-stats endpoints against overview figures
    const api = await createBffContext(
      baseURL ?? "http://localhost:3000",
      getAuthStatePath("org-manager"),
    );
    try {
      const from = overview!.salesFrom;
      const to = overview!.salesThrough;
      const salesDailyRes = await api.get(
        `/api/dev-gateway/api/v1/organizations/current/events/${targetEventId}/sales-daily?from=${from}&to=${to}`,
      );
      expect(salesDailyRes.status()).toBe(200);
      const salesDailyBody = (await salesDailyRes.json()) as {
        data?: { totalTicketsSold: number; totalGrossAmount: number };
      };
      expect(salesDailyBody.data?.totalTicketsSold).toBe(overview!.summary.totalTicketsSold);
      expect(salesDailyBody.data?.totalGrossAmount).toBe(overview!.summary.grossAmount);

      const checkinStatsRes = await api.get(
        `/api/dev-gateway/api/v1/organizations/current/events/${targetEventId}/checkin-stats`,
      );
      expect(checkinStatsRes.status()).toBe(200);
      const checkinStatsBody = (await checkinStatsRes.json()) as {
        data?: { sessions: Array<{ sessionId: string }> };
      };
      expect(checkinStatsBody.data?.sessions.length).toBe(overview!.sessions.length);
    } finally {
      await api.dispose();
    }

    expect(guard.getApiRecords().length).toBeGreaterThan(0);
  });

  test("handles non-existent eventId cleanly without 5xx", async ({ page, guard }) => {
    const missingId = "00000000-0000-0000-0000-000000000000";
    guard.expectApiError("CATALOG_EVENT_NOT_FOUND", { status: 404 });

    const eventResPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname ===
          `/api/dev-gateway/api/v1/organizations/current/events/${missingId}`,
    );

    await page.goto(`/org/events/${missingId}`, {
      waitUntil: "domcontentloaded",
    });

    const eventRes = await eventResPromise;
    expect(eventRes.status()).toBe(404);
    await expect(page.locator("#main-content")).toBeVisible();
  });
});
