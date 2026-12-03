import { test, expect } from "../fixtures/guard";
import { getAuthStatePath } from "../global-setup";
import { createBffContext } from "../helpers/auth";

interface OrgEventListItem {
  id: string;
  status?: string;
}

interface AttendeePagePayload {
  content: Array<{
    id: string;
    orderId: string;
    customerName: string | null;
    customerPhoneMasked: string | null;
    customerEmailMasked: string | null;
    status: string;
  }>;
  totalElements: number;
}

async function findEventWithAttendees(baseURL: string): Promise<string> {
  const api = await createBffContext(baseURL, getAuthStatePath("org-manager"));
  try {
    const eventsRes = await api.get(
      "/api/dev-gateway/api/v1/organizations/current/events?page=0&size=50",
    );
    expect(eventsRes.status()).toBe(200);
    const eventsBody = (await eventsRes.json()) as {
      data?: { content?: OrgEventListItem[] };
    };
    const events = eventsBody.data?.content ?? [];
    const published = events.filter((event) => event.status === "PUBLISHED");

    for (const candidate of published) {
      const attendeesRes = await api.get(
        `/api/dev-gateway/api/v1/organizations/current/events/${candidate.id}/attendees?page=0&size=1`,
      );
      if (attendeesRes.status() !== 200) continue;
      const attendeesBody = (await attendeesRes.json()) as {
        data?: AttendeePagePayload;
      };
      if ((attendeesBody.data?.totalElements ?? 0) > 0) {
        return candidate.id;
      }
    }

    if (published.length > 0) {
      return published[0].id;
    }
    throw new Error("No PUBLISHED event found for E2E Tickeasy Org to verify org-attendees.");
  } finally {
    await api.dispose();
  }
}

test.describe("C2 — Organizer attendees & presigned CSV export (org-attendees)", () => {
  test.use({ storageState: getAuthStatePath("org-manager") });

  let targetEventId = "";

  test.beforeAll(async ({ baseURL }) => {
    targetEventId = await findEventWithAttendees(baseURL ?? "http://localhost:3000");
  });

  test("lists masked attendees, filters/resets, and exports via real presigned URL", async ({
    page,
    guard,
  }) => {
    test.setTimeout(60_000);
    const attendeesListPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname ===
          `/api/dev-gateway/api/v1/organizations/current/events/${targetEventId}/attendees`,
    );

    await page.goto(`/org/events/${targetEventId}/attendees`, {
      waitUntil: "domcontentloaded",
    });

    const initialRes = await attendeesListPromise;
    expect(initialRes.status()).toBe(200);
    const initialBody = (await initialRes.json()) as { data?: AttendeePagePayload };
    const totalElements = initialBody.data?.totalElements ?? 0;
    expect(totalElements).toBeGreaterThan(0);

    await expect(
      page.getByRole("heading", { name: "Người tham dự", exact: true }),
    ).toBeVisible();

    // Masked contact info is displayed in the desktop table
    const firstRow = initialBody.data?.content[0];
    if (firstRow?.customerPhoneMasked) {
      await expect(
        page.getByRole("table").getByText(firstRow.customerPhoneMasked).first(),
      ).toBeVisible();
    }

    // Filter by status = CHECKED_IN -> verify real GET query with status param
    const filteredPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname ===
          `/api/dev-gateway/api/v1/organizations/current/events/${targetEventId}/attendees` &&
        new URL(res.url()).searchParams.get("status") === "CHECKED_IN",
    );
    await page.getByLabel("Trạng thái vé").selectOption("CHECKED_IN");
    const filteredRes = await filteredPromise;
    expect(filteredRes.status()).toBe(200);

    // Reset filters -> verify unfiltered request restores rows
    const resetPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname ===
          `/api/dev-gateway/api/v1/organizations/current/events/${targetEventId}/attendees` &&
        !new URL(res.url()).searchParams.has("status"),
    );
    const clearButton = page.getByRole("button", { name: "Xóa bộ lọc" }).first();
    await expect(clearButton).toBeVisible();
    await clearButton.click();
    const resetRes = await resetPromise;
    expect(resetRes.status()).toBe(200);

    // Trigger CSV export -> POST 202 + poll GET until COMPLETED with real presigned downloadUrl
    const exportButton = page.getByRole("button", { name: "Xuất danh sách" });
    await expect(exportButton).toBeEnabled();

    const createExportPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname ===
          `/api/dev-gateway/api/v1/organizations/current/events/${targetEventId}/attendee-exports`,
    );
    const completedExportPromise = page.waitForResponse(async (res) => {
      if (res.request().method() !== "GET") return false;
      const pathname = new URL(res.url()).pathname;
      if (
        !pathname.startsWith(
          `/api/dev-gateway/api/v1/organizations/current/events/${targetEventId}/attendee-exports/`,
        )
      ) {
        return false;
      }
      if (res.status() !== 200) return false;
      try {
        const payload = (await res.json()) as {
          data?: { status?: string; downloadUrl?: string | null };
        };
        return payload.data?.status === "COMPLETED";
      } catch {
        return false;
      }
    });

    await exportButton.click();

    const createRes = await createExportPromise;
    expect(createRes.status()).toBe(202);

    const completedRes = await completedExportPromise;
    expect(completedRes.status()).toBe(200);
    const completedBody = (await completedRes.json()) as {
      data?: { status?: string; downloadUrl?: string | null; rowCount?: number | null };
    };
    expect(completedBody.data?.downloadUrl).toMatch(/^https?:\/\//);
    expect(completedBody.data?.rowCount).toBeGreaterThan(0);

    await expect(page.getByText(/Đã xuất \d+ vé\./)).toBeVisible();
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

    await page.goto(`/org/events/${missingId}/attendees`, {
      waitUntil: "domcontentloaded",
    });

    const eventRes = await eventResPromise;
    expect(eventRes.status()).toBe(404);
    await expect(page.locator("#main-content")).toBeVisible();
  });
});
