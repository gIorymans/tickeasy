import { test, expect } from "../fixtures/guard";
import { getAuthStatePath } from "../global-setup";
import { createBffContext } from "../helpers/auth";
import {
  cleanupE2eSettlement,
  seedE2eSettlement,
  type SeededE2eSettlement,
} from "../helpers/seed-settlement";

interface OrgEventListItem {
  id: string;
  name?: { vi?: string; en?: string };
}

async function findAnyOrgEvent(baseURL: string): Promise<{ id: string; nameVi: string }> {
  const api = await createBffContext(baseURL, getAuthStatePath("org-manager"));
  try {
    const res = await api.get(
      "/api/dev-gateway/api/v1/organizations/current/events?page=0&size=20",
    );
    expect(res.status()).toBe(200);
    const body = (await res.json()) as { data?: { content?: OrgEventListItem[] } };
    const first = body.data?.content?.[0];
    if (!first) {
      throw new Error("No event found for E2E Tickeasy Org to link seeded settlement.");
    }
    return {
      id: first.id,
      nameVi: first.name?.vi || first.name?.en || first.id,
    };
  } finally {
    await api.dispose();
  }
}

test.describe("C8 — Organizer settlements & statement view (org-settlements)", () => {
  test.use({ storageState: getAuthStatePath("org-manager") });

  let seeded: SeededE2eSettlement | null = null;
  let linkedEventName = "";

  test.beforeAll(async ({ baseURL }) => {
    const event = await findAnyOrgEvent(baseURL ?? "http://localhost:3000");
    linkedEventName = event.nameVi;
    seeded = seedE2eSettlement({
      eventId: event.id,
      status: "APPROVED",
      grossAmount: 10_000_000,
      platformFeeAmount: 500_000,
      gatewayFeeAmount: 150_000,
    });
  });

  test.afterAll(() => {
    if (seeded) {
      cleanupE2eSettlement(seeded.settlementId);
    }
  });

  test("lists organization settlements, opens detail + statement, and downloads statement CSV", async ({
    page,
    guard,
  }) => {
    test.setTimeout(60_000);
    expect(seeded).not.toBeNull();
    const settlementId = seeded!.settlementId;

    const settlementsListPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname ===
          "/api/dev-gateway/api/v1/organizations/current/settlements",
    );
    const debtsListPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname ===
          "/api/dev-gateway/api/v1/organizations/current/debts",
    );

    await page.goto("/org/settlements", { waitUntil: "domcontentloaded" });

    expect((await settlementsListPromise).status()).toBe(200);
    expect((await debtsListPromise).status()).toBe(200);

    await expect(
      page.getByRole("heading", { name: "Quyết toán", exact: true }),
    ).toBeVisible();

    const table = page.getByRole("table");
    const detailLink = table.locator(`a[href*="/org/settlements/${settlementId}"]`).first();
    await expect(detailLink).toBeVisible();
    await expect(table.getByText(linkedEventName).first()).toBeVisible();
    await expect(table.getByText("Đã chốt").first()).toBeVisible();

    // Navigate into settlement detail -> verify real GET /{id} and /{id}/statement
    const detailPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname ===
          `/api/dev-gateway/api/v1/organizations/current/settlements/${settlementId}`,
    );
    const statementPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname ===
          `/api/dev-gateway/api/v1/organizations/current/settlements/${settlementId}/statement`,
    );

    await detailLink.click();

    expect((await detailPromise).status()).toBe(200);
    expect((await statementPromise).status()).toBe(200);

    await expect(page).toHaveURL(new RegExp(`/org/settlements/${settlementId}(?:\\?|$)`));
    await expect(page.getByText("Bản kê quyết toán")).toBeVisible();
    await expect(page.getByRole("heading", { name: linkedEventName })).toBeVisible();
    await expect(page.getByText("VIP").first()).toBeVisible();
    await expect(page.getByText("GA Standard").first()).toBeVisible();

    // Download CSV statement
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Tải bản kê CSV" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe(`ban-ke-quyet-toan-${settlementId}.csv`);

    expect(guard.getApiRecords().length).toBeGreaterThan(0);
  });

  test("returns ANALYTICS_SETTLEMENT_NOT_FOUND cleanly for non-existent settlementId", async ({
    page,
    guard,
  }) => {
    const missingId = "00000000-0000-0000-0000-000000000000";
    guard.expectApiError("ANALYTICS_SETTLEMENT_NOT_FOUND", { status: 404 });

    const detailResPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname ===
          `/api/dev-gateway/api/v1/organizations/current/settlements/${missingId}`,
    );

    await page.goto(`/org/settlements/${missingId}`, {
      waitUntil: "domcontentloaded",
    });

    const detailRes = await detailResPromise;
    expect(detailRes.status()).toBe(404);
    await expect(page.locator("#main-content")).toBeVisible();
  });
});
