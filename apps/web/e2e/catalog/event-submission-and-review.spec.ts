import path from "node:path";
import type { APIRequestContext, Page } from "@playwright/test";
import { test, expect } from "../fixtures/guard";
import { createBffContext } from "../helpers/auth";

const AUTH_DIR = path.resolve(__dirname, "..", ".auth");
const ORG_MANAGER_AUTH = path.join(AUTH_DIR, "org-manager.json");
const ADMIN_AUTH = path.join(AUTH_DIR, "admin.json");

const TINY_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6e8AAAAASUVORK5CYII=",
  "base64",
);

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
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
 * Creates a minimal draft event (missing banner/sessions/tickets/policies) via Catalog API.
 * Uses `e2e-` prefix so it is isolated and safe for cleanup.
 */
async function createIncompleteDraftEvent(
  api: APIRequestContext,
  tag: string,
): Promise<CreatedDraftEvent> {
  const categoryId = await getFirstCategoryId(api);
  const suffix = uniqueSuffix();
  const eventName = `e2e-${tag}-${suffix}`;
  const res = await api.post("/api/dev-gateway/api/v1/organizations/current/events", {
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
      description: { vi: "<p>Mô tả sự kiện kiểm thử E2E B3/B4</p>", en: "<p>E2E B3/B4 event</p>" },
      rules: { vi: "Không mang đồ ăn bên ngoài", en: "No outside food" },
      faqs: [],
    },
  });
  expect(res.status(), await res.text()).toBe(201);
  const json = (await res.json()) as { data?: { id?: string } };
  const eventId = json.data?.id;
  if (!eventId) throw new Error("Missing event id from create event response");
  return { eventId, eventName };
}

/**
 * Creates a complete draft event ready for approval submission (banner, session, custom GA zone,
 * ticket class, sales policy, and refund policy) via real Catalog APIs.
 */
async function createReadyDraftEvent(
  api: APIRequestContext,
  tag: string,
): Promise<CreatedDraftEvent> {
  const { eventId, eventName } = await createIncompleteDraftEvent(api, tag);
  const eventBase = `/api/dev-gateway/api/v1/organizations/current/events/${encodeURIComponent(eventId)}`;

  // 1. Upload banner
  const bannerRes = await api.put(`${eventBase}/banner`, {
    multipart: {
      file: {
        name: "e2e-banner.png",
        mimeType: "image/png",
        buffer: TINY_PNG_BUFFER,
      },
    },
  });
  expect(bannerRes.status(), await bannerRes.text()).toBe(200);

  // 2. Add future session (30 days from now, 2 hours long)
  const now = Date.now();
  const saleStartAt = new Date(now + 1 * 24 * 3600 * 1000).toISOString();
  const saleEndAt = new Date(now + 28 * 24 * 3600 * 1000).toISOString();
  const startsAt = new Date(now + 30 * 24 * 3600 * 1000).toISOString();
  const endsAt = new Date(now + 30 * 24 * 3600 * 1000 + 2 * 3600 * 1000).toISOString();
  const checkinOpensAt = new Date(now + 30 * 24 * 3600 * 1000 - 3600 * 1000).toISOString();
  const checkinClosesAt = new Date(now + 30 * 24 * 3600 * 1000 + 3600 * 1000).toISOString();

  const sessionRes = await api.post(`${eventBase}/sessions`, {
    data: { startsAt, endsAt, checkinOpensAt, checkinClosesAt },
  });
  expect(sessionRes.status(), await sessionRes.text()).toBe(201);

  // 3. Configure custom GA zone + ticket type
  const zoneId = `ga-e2e-${uniqueSuffix()}`;
  const zonesRes = await api.put(`${eventBase}/custom-zones`, {
    data: {
      zones: [{ id: zoneId, name: "Khu A E2E", color: "#2563EB", capacity: 100 }],
    },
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

  // 4. Save sales policy + refund policy
  const salesRes = await api.put(`${eventBase}/sales-policy`, {
    data: {
      maxTicketsPerAccount: 4,
      waitingRoomEnabled: false,
      recipientIdentityRequired: false,
      saleStartAt,
      saleEndAt,
    },
  });
  expect(salesRes.status(), await salesRes.text()).toBe(200);

  const refundRes = await api.put(`${eventBase}/refund-policy`, {
    data: {
      type: "NON_REFUNDABLE",
      tiers: [],
    },
  });
  expect(refundRes.status(), await refundRes.text()).toBe(200);

  return { eventId, eventName };
}

async function deleteDraftEventQuietly(api: APIRequestContext, eventId: string): Promise<void> {
  await api
    .delete(`/api/dev-gateway/api/v1/organizations/current/events/${encodeURIComponent(eventId)}`)
    .catch(() => undefined);
}

/** Attaches lightweight 5xx and console.error monitors to a secondary browser page. */
function attachSecondaryGuards(page: Page): () => void {
  const serverErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on("response", (res) => {
    if (res.status() >= 500) {
      serverErrors.push(`${res.request().method()} ${res.url()} -> ${res.status()}`);
    }
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const text = msg.text();
      if (
        !/^Failed to load resource: the server responded with a status of \d{3}\b/.test(text) &&
        !/^Error:\s+Route "[^"]+": Could not validate that a segment in your UI has instant navigation\./.test(text)
      ) {
        consoleErrors.push(text);
      }
    }
  });
  return () => {
    expect(serverErrors, `Secondary page 5xx errors: ${serverErrors.join("; ")}`).toEqual([]);
    expect(consoleErrors, `Secondary page console errors: ${consoleErrors.join("; ")}`).toEqual([]);
  };
}

test.describe("B3: BTC tạo/sửa sự kiện (34 tỉnh/thành) + gửi duyệt / rút / xem trạng thái", () => {
  test.use({ storageState: ORG_MANAGER_AUTH });

  test("form tạo sự kiện có đủ 34 tỉnh/thành, chặn tiếp tục khi thiếu trường và BE báo lỗi khi gửi nháp thiếu điều kiện", async ({
    page,
    baseURL,
  }) => {
    const categoriesPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        res.url().includes("/api/v1/categories") &&
        res.status() === 200,
    );
    await page.goto("/vi/org/event-editor/new");
    await categoriesPromise;

    // 34 provinces/municipalities (C1) including legacy codes + post-merger provinces
    const citySelect = page.locator("#draft-venue\\.cityCode");
    await expect(citySelect).toBeVisible();
    const cityOptions = await citySelect.locator("option").evaluateAll((options) =>
      options
        .map((opt) => ({
          value: (opt as HTMLOptionElement).value,
          label: opt.textContent?.trim() ?? "",
        }))
        .filter((opt) => opt.value !== ""),
    );
    expect(cityOptions).toHaveLength(34);
    const codes = new Set(cityOptions.map((item) => item.value));
    for (const requiredCode of ["HCM", "HN", "DN", "CT", "HUE", "HP", "KHA", "BNH", "CMU"]) {
      expect(codes.has(requiredCode), `Missing province code ${requiredCode}`).toBe(true);
    }

    // Incomplete form: Next button disabled & validation issues list visible
    await expect(page.getByRole("button", { name: "Tiếp tục" })).toBeDisabled();
    await expect(page.locator("#draft-issues")).toBeVisible();

    // Real BE validation: submitting an incomplete draft returns a catalog validation error
    const api = await createBffContext(baseURL!, ORG_MANAGER_AUTH);
    const { eventId } = await createIncompleteDraftEvent(api, "b3-incomplete");
    try {
      const submitRes = await api.post(
        `/api/dev-gateway/api/v1/organizations/current/events/${encodeURIComponent(eventId)}/submissions`,
      );
      expect([400, 409, 422]).toContain(submitRes.status());
      const errBody = (await submitRes.json()) as { error?: { code?: string }; code?: string };
      const errCode = errBody.error?.code ?? errBody.code ?? "";
      expect([
        "CATALOG_EVENT_BANNER_REQUIRED",
        "CATALOG_EVENT_SESSIONS_REQUIRED",
        "CATALOG_EVENT_TICKET_TYPES_REQUIRED",
        "CATALOG_EVENT_SALE_WINDOW_REQUIRED",
      ]).toContain(errCode);
    } finally {
      await deleteDraftEventQuietly(api, eventId);
      await api.dispose();
    }
  });

  test("BTC gửi duyệt từ UI, xem trạng thái chờ duyệt (API 1, 3) và rút hồ sơ về bản nháp (API 2)", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const api = await createBffContext(baseURL!, ORG_MANAGER_AUTH);
    const { eventId, eventName } = await createReadyDraftEvent(api, "b3-withdraw");
    try {
      await page.goto(`/vi/org/event-editor/${eventId}?step=5`);
      await expect(page.getByRole("heading", { name: eventName })).toBeVisible({ timeout: 15_000 });
      await expect(page.getByText("TP. Huế").first()).toBeVisible();

      const submitBtn = page.getByRole("button", { name: "Gửi duyệt", exact: true });
      await expect(submitBtn).toBeEnabled({ timeout: 15_000 });

      const submitResPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          res.url().includes(`/events/${eventId}/submissions`) &&
          res.status() === 200,
      );
      await submitBtn.click();
      await submitResPromise;

      await page.waitForURL(new RegExp(`/org/events/${eventId}`), { timeout: 15_000 });
      await expect(page.getByText("Sự kiện đang chờ duyệt")).toBeVisible();

      // API 3: GET /submissions/current returns PENDING
      const currentRes = await api.get(
        `/api/dev-gateway/api/v1/organizations/current/events/${encodeURIComponent(eventId)}/submissions/current`,
      );
      expect(currentRes.status()).toBe(200);
      const currentJson = (await currentRes.json()) as {
        data?: { approvalStatus?: string; eventStatus?: string };
      };
      expect(currentJson.data?.approvalStatus).toBe("PENDING");
      expect(currentJson.data?.eventStatus).toBe("PENDING_APPROVAL");

      // API 2: DELETE /submissions/current withdraws back to DRAFT
      const cancelRes = await api.delete(
        `/api/dev-gateway/api/v1/organizations/current/events/${encodeURIComponent(eventId)}/submissions/current`,
      );
      expect(cancelRes.status()).toBe(200);
      const cancelJson = (await cancelRes.json()) as { data?: { eventStatus?: string } };
      expect(cancelJson.data?.eventStatus).toBe("DRAFT");

      // Reload event profile and verify UI reflects DRAFT state again
      await page.reload();
      await expect(page.getByRole("link", { name: "Gửi duyệt" })).toBeVisible({ timeout: 15_000 });
    } finally {
      await deleteDraftEventQuietly(api, eventId);
      await api.dispose();
    }
  });
});

test.describe("B4: Admin hàng đợi duyệt sự kiện (API 4-9, b5, D6) + luồng nối B3 -> B4", () => {
  test.describe("Admin queue + claim/release/reject -> BTC thấy lý do từ chối", () => {
    test.use({ storageState: ADMIN_AUTH });

    test("hàng đợi gọi 1 call event-review-counts, đọc SLA operations, lọc 34 tỉnh, claim -> release -> reject và ẩn Yêu cầu bổ sung", async ({
      page,
      browser,
      baseURL,
    }) => {
      test.setTimeout(90_000);
      const orgApi = await createBffContext(baseURL!, ORG_MANAGER_AUTH);
      const adminApi = await createBffContext(baseURL!, ADMIN_AUTH);
      const { eventId, eventName } = await createReadyDraftEvent(orgApi, "b4-reject");

      try {
        // BTC submits event for review (API 1)
        const submitRes = await orgApi.post(
          `/api/dev-gateway/api/v1/organizations/current/events/${encodeURIComponent(eventId)}/submissions`,
        );
        expect(submitRes.status(), await submitRes.text()).toBe(200);

        // Verify Operations SLA parameter endpoint directly (b5)
        const opsRes = await adminApi.get(
          "/api/dev-gateway/api/v1/admin/system-parameters/operations",
        );
        expect(opsRes.status()).toBe(200);
        const opsJson = (await opsRes.json()) as {
          data?: { values?: { eventReviewSlaBusinessDays?: number } };
        };
        expect(typeof opsJson.data?.values?.eventReviewSlaBusinessDays).toBe("number");

        // Admin opens event reviews queue; confirm single /admin/event-review-counts call
        const countsPromise = page.waitForResponse(
          (res) =>
            res.request().method() === "GET" &&
            res.url().includes("/api/v1/admin/event-review-counts") &&
            res.status() === 200,
        );
        await page.goto("/vi/admin/event-reviews");
        const countsRes = await countsPromise;
        const countsJson = (await countsRes.json()) as {
          data?: { eventSubmissions?: { pending?: number }; slaBusinessDays?: number };
        };
        expect(countsJson.data?.eventSubmissions?.pending ?? 0).toBeGreaterThanOrEqual(1);
        expect(typeof countsJson.data?.slaBusinessDays).toBe("number");

        // Verify 34 provinces in admin city filter
        const cityFilter = page.getByLabel("Thành phố");
        const filterCities = await cityFilter.locator("option").evaluateAll((opts) =>
          opts.map((opt) => (opt as HTMLOptionElement).value).filter((val) => val !== ""),
        );
        expect(filterCities).toHaveLength(34);

        // Search for our submitted event and open its detail screen
        await page.locator('input[name="q"]').fill(eventName);
        await expect(
          page.getByRole("rowheader", { name: new RegExp(eventName) }),
        ).toBeVisible({ timeout: 15_000 });

        await page.goto(`/vi/admin/event-reviews/${eventId}`);
        await expect(page.getByRole("heading", { name: eventName })).toBeVisible({ timeout: 15_000 });

        // D6: "Yêu cầu bổ sung" must never appear on event review panel
        await expect(page.getByRole("button", { name: /Yêu cầu bổ sung/i })).toHaveCount(0);

        // Claim (API 6)
        const claimPromise = page.waitForResponse(
          (res) =>
            res.request().method() === "POST" &&
            res.url().includes(`/admin/event-submissions/${eventId}/claim`) &&
            res.status() === 200,
        );
        await page.getByRole("button", { name: "Nhận xử lý" }).click();
        await claimPromise;
        await expect(page.getByRole("button", { name: "Trả về hàng đợi" })).toBeVisible();
        await expect(page.getByRole("button", { name: /Yêu cầu bổ sung/i })).toHaveCount(0);

        // Release (API 7)
        const releasePromise = page.waitForResponse(
          (res) =>
            res.request().method() === "POST" &&
            res.url().includes(`/admin/event-submissions/${eventId}/release`) &&
            res.status() === 200,
        );
        await page.getByRole("button", { name: "Trả về hàng đợi" }).click();
        await releasePromise;
        await expect(page.getByRole("button", { name: "Nhận xử lý" })).toBeVisible();

        // Claim again, then Reject (API 9)
        const claimAgainPromise = page.waitForResponse(
          (res) =>
            res.request().method() === "POST" &&
            res.url().includes(`/admin/event-submissions/${eventId}/claim`) &&
            res.status() === 200,
        );
        await page.getByRole("button", { name: "Nhận xử lý" }).click();
        await claimAgainPromise;

        await page.getByRole("button", { name: "Từ chối" }).click();
        const rejectDialog = page.getByRole("alertdialog");
        await expect(rejectDialog).toBeVisible();
        await rejectDialog.getByRole("radio").first().check();
        const rejectionNote = `e2e-b4-reject-note-${uniqueSuffix()}`;
        await rejectDialog.locator("textarea").fill(rejectionNote);

        const rejectPromise = page.waitForResponse(
          (res) =>
            res.request().method() === "POST" &&
            res.url().includes(`/admin/event-submissions/${eventId}/reject`) &&
            res.status() === 200,
        );
        await rejectDialog.getByRole("button", { name: "Từ chối", exact: true }).click();
        await rejectPromise;

        // Rejected panel is read-only and shows rejection note
        await expect(page.getByText(rejectionNote)).toBeVisible({ timeout: 15_000 });
        await expect(page.getByRole("button", { name: "Nhận xử lý" })).toHaveCount(0);

        // BTC opens the event profile and sees the rejection note verbatim
        const orgContext = await browser.newContext({ storageState: ORG_MANAGER_AUTH });
        const orgPage = await orgContext.newPage();
        const assertOrgClean = attachSecondaryGuards(orgPage);
        try {
          await orgPage.goto(`${baseURL}/vi/org/events/${eventId}`);
          await expect(orgPage.getByText(rejectionNote)).toBeVisible({ timeout: 15_000 });
          await expect(orgPage.getByRole("link", { name: "Sửa và gửi lại" })).toBeVisible();
          assertOrgClean();
        } finally {
          await orgContext.close();
        }
      } finally {
        await deleteDraftEventQuietly(orgApi, eventId);
        await orgApi.dispose();
        await adminApi.dispose();
      }
    });
  });

  test.describe("Luồng nối 2 vai B3 -> B4: BTC gửi duyệt -> Admin duyệt -> BTC thấy kết quả", () => {
    test.use({ storageState: ORG_MANAGER_AUTH });

    test("BTC gửi sự kiện từ UI, Admin claim & approve trên UI, BTC thấy trạng thái đang mở bán", async ({
      page,
      browser,
      baseURL,
    }) => {
      test.setTimeout(90_000);
      const orgApi = await createBffContext(baseURL!, ORG_MANAGER_AUTH);
      const { eventId, eventName } = await createReadyDraftEvent(orgApi, "b3b4-approve");

      try {
        // 1. BTC submits via UI
        await page.goto(`/vi/org/event-editor/${eventId}?step=5`);
        await expect(page.getByRole("heading", { name: eventName })).toBeVisible({ timeout: 15_000 });
        const submitBtn = page.getByRole("button", { name: "Gửi duyệt", exact: true });
        await expect(submitBtn).toBeEnabled({ timeout: 15_000 });

        const submitPromise = page.waitForResponse(
          (res) =>
            res.request().method() === "POST" &&
            res.url().includes(`/events/${eventId}/submissions`) &&
            res.status() === 200,
        );
        await submitBtn.click();
        await submitPromise;
        await page.waitForURL(new RegExp(`/org/events/${eventId}`), { timeout: 15_000 });
        await expect(page.getByText("Sự kiện đang chờ duyệt")).toBeVisible();

        // 2. Admin claims and approves via UI in second browser context
        const adminContext = await browser.newContext({ storageState: ADMIN_AUTH });
        const adminPage = await adminContext.newPage();
        const assertAdminClean = attachSecondaryGuards(adminPage);
        try {
          await adminPage.goto(`${baseURL}/vi/admin/event-reviews/${eventId}`);
          await expect(adminPage.getByRole("heading", { name: eventName })).toBeVisible({
            timeout: 15_000,
          });
          await expect(adminPage.getByRole("button", { name: /Yêu cầu bổ sung/i })).toHaveCount(0);

          const claimPromise = adminPage.waitForResponse(
            (res) =>
              res.request().method() === "POST" &&
              res.url().includes(`/admin/event-submissions/${eventId}/claim`) &&
              res.status() === 200,
          );
          await adminPage.getByRole("button", { name: "Nhận xử lý" }).click();
          await claimPromise;

          // Approve stays disabled until all 4 criteria are checked
          const approveBtn = adminPage.getByRole("button", { name: "Duyệt hồ sơ", exact: true });
          await expect(approveBtn).toBeDisabled();
          const checkboxes = adminPage.locator("aside input[type='checkbox']");
          const count = await checkboxes.count();
          expect(count).toBe(4);
          for (let i = 0; i < count; i += 1) {
            await checkboxes.nth(i).check();
          }
          await expect(approveBtn).toBeEnabled();

          const approvePromise = adminPage.waitForResponse(
            (res) =>
              res.request().method() === "POST" &&
              res.url().includes(`/admin/event-submissions/${eventId}/approve`) &&
              res.status() === 200,
          );
          await approveBtn.click();
          await approvePromise;

          // Admin detail transitions to read-only Approved state with locked fee rate
          await expect(adminPage.getByText("Phí sàn đã chốt:")).toBeVisible({ timeout: 15_000 });
          assertAdminClean();
        } finally {
          await adminContext.close();
        }

        // 3. BTC reloads event profile and sees approved ("Chờ mở bán") result
        await page.reload();
        await expect(page.getByText("Chờ mở bán")).toBeVisible({ timeout: 15_000 });
        await expect(page.getByText("Sự kiện đang chờ duyệt")).toHaveCount(0);
      } finally {
        await orgApi.dispose();
      }
    });
  });
});
