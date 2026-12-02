import path from "node:path";
import type { APIRequestContext } from "@playwright/test";
import { test, expect } from "../fixtures/guard";
import { createBffContext } from "../helpers/auth";

const AUTH_DIR = path.resolve(__dirname, "..", ".auth");
const ADMIN_AUTH = path.join(AUTH_DIR, "admin.json");
const ORG_MANAGER_AUTH = path.join(AUTH_DIR, "org-manager.json");

const TINY_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6e8AAAAASUVORK5CYII=",
  "base64",
);

const DEFAULT_FEE_RATE_PATH = "/api/dev-gateway/api/v1/admin/fee-rates/default";

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Basis points as the screen writes them: 500 -> "5%", 510 -> "5,1%". */
function asPercent(bp: number): string {
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(bp / 100)}%`;
}

async function getDefaultFeeRateBp(api: APIRequestContext): Promise<number> {
  const res = await api.get(DEFAULT_FEE_RATE_PATH);
  expect(res.status(), await res.text()).toBe(200);
  const json = (await res.json()) as { data?: { defaultFeeRateBp?: number } };
  const bp = json.data?.defaultFeeRateBp;
  if (typeof bp !== "number") throw new Error("Missing defaultFeeRateBp in the default fee rate response");
  return bp;
}

async function setDefaultFeeRateBp(api: APIRequestContext, defaultFeeRateBp: number): Promise<void> {
  await api.put(DEFAULT_FEE_RATE_PATH, { data: { defaultFeeRateBp } });
}

async function getFirstCategoryId(api: APIRequestContext): Promise<string> {
  const res = await api.get("/api/dev-gateway/api/v1/categories");
  expect(res.status()).toBe(200);
  const body = (await res.json()) as { data?: { id: string }[] };
  const firstId = body.data?.[0]?.id;
  if (!firstId) throw new Error("No active categories returned from /api/v1/categories");
  return firstId;
}

interface CreatedDraftEvent {
  eventId: string;
  eventName: string;
}

/**
 * Creates a complete draft event (banner, session, GA zone, ticket class and policies) through the
 * organizer Catalog API, then submits it for approval. Uses the `e2e-` prefix for cleanup.
 */
async function createSubmittedEvent(api: APIRequestContext, tag: string): Promise<CreatedDraftEvent> {
  const categoryId = await getFirstCategoryId(api);
  const suffix = uniqueSuffix();
  const eventName = `e2e-b1-${tag}-${suffix}`;

  const createRes = await api.post("/api/dev-gateway/api/v1/organizations/current/events", {
    data: {
      contentLocale: "vi",
      name: { vi: eventName, en: eventName },
      categoryId,
      venue: {
        name: { vi: "Nhà hát E2E", en: "E2E Theater" },
        city: { code: "HUE", name: { vi: "TP. Huế", en: "Hue" } },
        address: { vi: "01 Lê Lợi, TP. Huế", en: "01 Le Loi, Hue" },
        location: { type: "Point", coordinates: [107.5909, 16.4637] },
        maxCapacity: 200,
      },
      description: { vi: "<p>Mô tả sự kiện kiểm thử E2E B1</p>", en: "<p>E2E B1 event</p>" },
      rules: { vi: "Không mang đồ ăn bên ngoài", en: "No outside food" },
      faqs: [],
    },
  });
  expect(createRes.status(), await createRes.text()).toBe(201);
  const created = (await createRes.json()) as { data?: { id?: string } };
  const eventId = created.data?.id;
  if (!eventId) throw new Error("Missing event id from create event response");

  const eventBase = `/api/dev-gateway/api/v1/organizations/current/events/${encodeURIComponent(eventId)}`;

  const bannerRes = await api.put(`${eventBase}/banner`, {
    multipart: { file: { name: "e2e-banner.png", mimeType: "image/png", buffer: TINY_PNG_BUFFER } },
  });
  expect(bannerRes.status(), await bannerRes.text()).toBe(200);

  const now = Date.now();
  const day = 24 * 3600 * 1000;
  const saleStartAt = new Date(now + day).toISOString();
  const saleEndAt = new Date(now + 28 * day).toISOString();
  const startsAt = new Date(now + 30 * day).toISOString();
  const endsAt = new Date(now + 30 * day + 2 * 3600 * 1000).toISOString();
  const checkinOpensAt = new Date(now + 30 * day - 3600 * 1000).toISOString();
  const checkinClosesAt = new Date(now + 30 * day + 3600 * 1000).toISOString();

  const sessionRes = await api.post(`${eventBase}/sessions`, {
    data: { startsAt, endsAt, checkinOpensAt, checkinClosesAt },
  });
  expect(sessionRes.status(), await sessionRes.text()).toBe(201);

  const zoneId = `ga-e2e-${uniqueSuffix()}`;
  const zonesRes = await api.put(`${eventBase}/custom-zones`, {
    data: { zones: [{ id: zoneId, name: "Khu A E2E", color: "#2563EB", capacity: 100 }] },
  });
  expect(zonesRes.status(), await zonesRes.text()).toBe(200);

  const ticketRes = await api.post(`${eventBase}/ticket-types`, {
    data: {
      name: { vi: "Vé Tiêu Chuẩn E2E", en: "Standard E2E Ticket" },
      price: 250000,
      totalQuantity: 100,
      seatType: "GA",
      zones: [zoneId],
      maxPerOrder: 4,
    },
  });
  expect(ticketRes.status(), await ticketRes.text()).toBe(201);

  const salesRes = await api.put(`${eventBase}/sales-policy`, {
    data: { maxTicketsPerAccount: 4, waitingRoomEnabled: false, recipientIdentityRequired: false, saleStartAt, saleEndAt },
  });
  expect(salesRes.status(), await salesRes.text()).toBe(200);

  const refundRes = await api.put(`${eventBase}/refund-policy`, { data: { type: "NON_REFUNDABLE", tiers: [] } });
  expect(refundRes.status(), await refundRes.text()).toBe(200);

  const submitRes = await api.post(`${eventBase}/submissions`);
  expect(submitRes.status(), await submitRes.text()).toBe(200);

  return { eventId, eventName };
}

test.describe("B1: Admin tỷ lệ phí — mức chung, ghi đè và lịch sử thật", () => {
  test.use({ storageState: ADMIN_AUTH });

  test("đọc mức chung/lịch sử thật từ Catalog, lưu mức mới sinh dòng lịch sử rồi hoàn nguyên", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const adminApi = await createBffContext(baseURL!, ADMIN_AUTH);
    const originalBp = await getDefaultFeeRateBp(adminApi);
    const nextBp = originalBp <= 1490 ? originalBp + 10 : originalBp - 10;

    try {
      const historyLoaded = page.waitForResponse(
        (res) => res.request().method() === "GET" && new URL(res.url()).pathname.endsWith("/admin/fee-rates/history") && res.status() === 200,
      );
      await page.goto("/admin/fee-rates", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Tỷ lệ phí" })).toBeVisible({ timeout: 30_000 });
      expect((await historyLoaded).status()).toBe(200);

      // The platform row shows what Catalog holds right now.
      await page.getByRole("tab", { name: /Mức chung/ }).click();
      await page.getByRole("button", { name: "Sửa tỷ lệ của Mức chung" }).click();
      await expect(page.getByRole("textbox", { name: "Mức chung" })).toHaveValue(
        new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(originalBp / 100),
      );

      await page.getByRole("textbox", { name: "Mức chung" }).fill(String(nextBp / 100).replace(".", ","));
      await page.getByRole("button", { name: "Xem lại và lưu" }).click();
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText(`Mức chung: ${asPercent(originalBp)} → ${asPercent(nextBp)}`)).toBeVisible();

      const saveRes = page.waitForResponse(
        (res) => res.request().method() === "PUT" && new URL(res.url()).pathname.endsWith("/admin/fee-rates/default"),
      );
      const historyAfterSave = page.waitForResponse(
        (res) => res.request().method() === "GET" && new URL(res.url()).pathname.endsWith("/admin/fee-rates/history") && res.status() === 200,
      );
      await dialog.getByRole("button", { name: "Lưu thay đổi" }).click();
      expect((await saveRes).status()).toBe(200);

      // b4: the new row comes from the backend history endpoint, not from the current default/overrides.
      const historyJson = (await (await historyAfterSave).json()) as {
        data?: { content?: { scope?: string; key?: string; previousValue?: number | null; newValue?: number | null }[] };
      };
      const newest = historyJson.data?.content?.[0];
      expect(newest?.scope).toBe("PLATFORM");
      expect(newest?.key).toBe("defaultFeeRateBp");
      expect(newest?.previousValue).toBe(originalBp);
      expect(newest?.newValue).toBe(nextBp);

      await expect(page.getByText("Đã lưu tỷ lệ phí.", { exact: false }).first()).toBeVisible();
      await expect(page.getByRole("row", { name: new RegExp(`${asPercent(originalBp)} → ${asPercent(nextBp)}`) }).first()).toBeVisible();
    } finally {
      await setDefaultFeeRateBp(adminApi, originalBp);
      await adminApi.dispose();
    }
  });

  test("hiện tỷ lệ đã chốt của sự kiện và báo CATALOG_EVENT_FEE_ALREADY_LOCKED khi sự kiện vừa được duyệt", async ({
    page,
    baseURL,
    expectApiError,
  }) => {
    test.setTimeout(120_000);
    const orgApi = await createBffContext(baseURL!, ORG_MANAGER_AUTH);
    const adminApi = await createBffContext(baseURL!, ADMIN_AUTH);
    const event = await createSubmittedEvent(orgApi, "locked");

    try {
      // Loads the fee screen while the event is still unlocked, so the picker offers an own rate.
      const eventsPage = page.waitForResponse(
        (res) => res.request().method() === "GET" && new URL(res.url()).pathname.endsWith("/admin/events") && res.status() === 200,
      );
      await page.goto("/admin/fee-rates", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Tỷ lệ phí" })).toBeVisible({ timeout: 30_000 });
      expect((await eventsPage).status()).toBe(200);

      await page.getByRole("tab", { name: /Theo sự kiện/ }).click();
      await page.getByRole("button", { name: "Thêm sự kiện" }).click();
      await page.getByRole("searchbox", { name: "Tìm sự kiện để đặt tỷ lệ riêng" }).fill(event.eventName);
      await page.getByRole("button", { name: `Đặt tỷ lệ riêng cho ${event.eventName}` }).click();
      await page.getByRole("textbox", { name: `Tỷ lệ riêng ${event.eventName}` }).fill("4");
      await expect(page.getByText("Có thay đổi chưa lưu", { exact: false })).toBeVisible();

      // Admin approves the event in the background; the open screen now holds a stale "unlocked" row.
      const claimRes = await adminApi.post(`/api/dev-gateway/api/v1/admin/event-submissions/${event.eventId}/claim`);
      expect(claimRes.status(), await claimRes.text()).toBe(200);
      const approveRes = await adminApi.post(`/api/dev-gateway/api/v1/admin/event-submissions/${event.eventId}/approve`, {
        data: { reviewNote: "e2e-b1 approve before stale override" },
      });
      expect(approveRes.status(), await approveRes.text()).toBe(200);

      expectApiError("CATALOG_EVENT_FEE_ALREADY_LOCKED", { pathPattern: /\/admin\/fee-rates\/overrides$/ });
      await page.getByRole("button", { name: "Xem lại và lưu" }).click();
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toBeVisible();

      const createRes = page.waitForResponse(
        (res) => res.request().method() === "POST" && new URL(res.url()).pathname.endsWith("/admin/fee-rates/overrides"),
      );
      await dialog.getByRole("button", { name: "Lưu thay đổi" }).click();
      expect((await createRes).status()).toBe(409);

      await expect(
        dialog.getByText("Sự kiện đã được duyệt lần đầu nên tỷ lệ phí đã chốt, không thể đặt hay sửa tỷ lệ riêng."),
      ).toBeVisible();
      await dialog.getByRole("button", { name: "Hủy" }).click();
      await expect(dialog).toBeHidden();

      // Reloaded data shows the frozen rate and no add button for this event.
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Tỷ lệ phí" })).toBeVisible({ timeout: 30_000 });
      await page.getByRole("tab", { name: /Theo sự kiện/ }).click();
      await page.getByRole("button", { name: "Thêm sự kiện" }).click();
      await page.getByRole("searchbox", { name: "Tìm sự kiện để đặt tỷ lệ riêng" }).fill(event.eventName);
      await expect(page.getByText(/Đã chốt .* khi duyệt ngày/).first()).toBeVisible({ timeout: 15_000 });
      await expect(page.getByRole("button", { name: `Đặt tỷ lệ riêng cho ${event.eventName}` })).toHaveCount(0);
    } finally {
      await adminApi
        .delete(`/api/dev-gateway/api/v1/organizations/current/events/${encodeURIComponent(event.eventId)}`)
        .catch(() => undefined);
      await orgApi.dispose();
      await adminApi.dispose();
    }
  });
});

test.describe("B1 — Bảo vệ quyền truy cập", () => {
  test.use({ storageState: path.join(AUTH_DIR, "buyer.json") });

  test("buyer vào /admin/fee-rates bị chặn 403 và không thấy màn tỷ lệ phí", async ({ page, expectApiError }) => {
    expectApiError("IDENTITY_PLATFORM_STAFF_REQUIRED");
    const staffProbe = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/platform-staff/me",
    );
    await page.goto("/admin/fee-rates", { waitUntil: "domcontentloaded" });
    expect((await staffProbe).status()).toBe(403);
    await expect(page.getByRole("heading", { name: "Tỷ lệ phí" })).toBeHidden();
  });
});
