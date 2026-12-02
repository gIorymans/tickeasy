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

interface ApprovedEventFixture {
  eventId: string;
  eventName: string;
}

/**
 * Creates a complete `e2e-*` event, submits it as org-manager, and approves it as admin via real
 * Catalog APIs so B5/B6 tests start from an isolated APPROVED event.
 */
async function createApprovedEvent(
  orgApi: APIRequestContext,
  adminApi: APIRequestContext,
  tag: string,
): Promise<ApprovedEventFixture> {
  const categoryId = await getFirstCategoryId(orgApi);
  const suffix = uniqueSuffix();
  const eventName = `e2e-${tag}-${suffix}`;

  const createRes = await orgApi.post("/api/dev-gateway/api/v1/organizations/current/events", {
    data: {
      contentLocale: "vi",
      name: { vi: eventName, en: eventName },
      categoryId,
      venue: {
        name: { vi: "Nhà hát E2E B5B6", en: "E2E B5B6 Theater" },
        city: { code: "HCM", name: { vi: "TP. Hồ Chí Minh", en: "Ho Chi Minh City" } },
        address: { vi: "01 Đồng Khởi, Quận 1", en: "01 Dong Khoi, District 1" },
        location: { type: "Point", coordinates: [106.7009, 10.7769] },
        maxCapacity: 200,
      },
      description: {
        vi: "<p>Mô tả sự kiện kiểm thử E2E B5/B6</p>",
        en: "<p>E2E B5/B6 event description</p>",
      },
      rules: { vi: "Không mang đồ ăn bên ngoài", en: "No outside food" },
      faqs: [],
    },
  });
  expect(createRes.status(), await createRes.text()).toBe(201);
  const createJson = (await createRes.json()) as { data?: { id?: string } };
  const eventId = createJson.data?.id;
  if (!eventId) throw new Error("Missing event id from create event response");

  const eventBase = `/api/dev-gateway/api/v1/organizations/current/events/${encodeURIComponent(eventId)}`;

  const bannerRes = await orgApi.put(`${eventBase}/banner`, {
    multipart: {
      file: {
        name: "e2e-banner.png",
        mimeType: "image/png",
        buffer: TINY_PNG_BUFFER,
      },
    },
  });
  expect(bannerRes.status(), await bannerRes.text()).toBe(200);

  const now = Date.now();
  const saleStartAt = new Date(now + 1 * 24 * 3600 * 1000).toISOString();
  const saleEndAt = new Date(now + 28 * 24 * 3600 * 1000).toISOString();
  const startsAt = new Date(now + 30 * 24 * 3600 * 1000).toISOString();
  const endsAt = new Date(now + 30 * 24 * 3600 * 1000 + 2 * 3600 * 1000).toISOString();
  const checkinOpensAt = new Date(now + 30 * 24 * 3600 * 1000 - 3600 * 1000).toISOString();
  const checkinClosesAt = new Date(now + 30 * 24 * 3600 * 1000 + 3600 * 1000).toISOString();

  const sessionRes = await orgApi.post(`${eventBase}/sessions`, {
    data: { startsAt, endsAt, checkinOpensAt, checkinClosesAt },
  });
  expect(sessionRes.status(), await sessionRes.text()).toBe(201);

  const zoneId = `ga-e2e-${uniqueSuffix()}`;
  const zonesRes = await orgApi.put(`${eventBase}/custom-zones`, {
    data: {
      zones: [{ id: zoneId, name: "Khu A E2E", color: "#2563EB", capacity: 100 }],
    },
  });
  expect(zonesRes.status(), await zonesRes.text()).toBe(200);

  const ticketRes = await orgApi.post(`${eventBase}/ticket-types`, {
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

  const salesRes = await orgApi.put(`${eventBase}/sales-policy`, {
    data: {
      maxTicketsPerAccount: 4,
      waitingRoomEnabled: false,
      recipientIdentityRequired: false,
      saleStartAt,
      saleEndAt,
    },
  });
  expect(salesRes.status(), await salesRes.text()).toBe(200);

  const refundRes = await orgApi.put(`${eventBase}/refund-policy`, {
    data: { type: "NON_REFUNDABLE", tiers: [] },
  });
  expect(refundRes.status(), await refundRes.text()).toBe(200);

  // Submit -> Admin claim -> Admin approve
  const submitRes = await orgApi.post(`${eventBase}/submissions`);
  expect(submitRes.status(), await submitRes.text()).toBe(200);

  const adminSubmissionBase = `/api/dev-gateway/api/v1/admin/event-submissions/${encodeURIComponent(eventId)}`;
  const claimRes = await adminApi.post(`${adminSubmissionBase}/claim`);
  expect(claimRes.status(), await claimRes.text()).toBe(200);

  const approveRes = await adminApi.post(`${adminSubmissionBase}/approve`, { data: {} });
  expect(approveRes.status(), await approveRes.text()).toBe(200);

  return { eventId, eventName };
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

test.describe("B5: Change request BTC + admin duyệt diff (API 10-18, b5, D6)", () => {
  test.use({ storageState: ORG_MANAGER_AUTH });

  test("BTC gửi CR từ UI, gửi CR thứ 2 báo CATALOG_CHANGE_REQUEST_ALREADY_PENDING, Admin claim -> release -> approve diff và BTC thấy tên mới", async ({
    page,
    browser,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const orgApi = await createBffContext(baseURL!, ORG_MANAGER_AUTH);
    const adminApi = await createBffContext(baseURL!, ADMIN_AUTH);
    const { eventId, eventName } = await createApprovedEvent(orgApi, adminApi, "b5-approve");
    const updatedName = `${eventName} Updated`;
    const reason = `e2e-b5-reason-${uniqueSuffix()}`;

    try {
      // 1. BTC opens approved event info editor and submits a change request
      const crListPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          res.url().includes(`/events/${eventId}/change-requests`) &&
          res.status() === 200,
      );
      await page.goto(`/vi/org/events/${eventId}/info`);
      await crListPromise;

      const nameInput = page.locator("input[name='name.vi']");
      await expect(nameInput).toHaveValue(eventName, { timeout: 15_000 });
      await nameInput.fill(updatedName);

      await page.getByRole("button", { name: "Xem lại thay đổi" }).click();
      const reviewDialog = page.getByRole("dialog");
      await expect(reviewDialog).toBeVisible();
      await expect(reviewDialog.getByText(updatedName)).toBeVisible();

      await reviewDialog.locator("#change-reason").fill(reason);

      const createCrPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          res.url().includes(`/events/${eventId}/change-requests`) &&
          res.status() === 201,
      );
      await reviewDialog.getByRole("button", { name: "Gửi duyệt thay đổi" }).click();
      const createCrRes = await createCrPromise;
      const createCrJson = (await createCrRes.json()) as { data?: { id?: string } };
      const crId = createCrJson.data?.id;
      expect(crId).toBeTruthy();

      await expect(
        page.getByText("Đã có thay đổi đang chờ duyệt. Bạn vẫn có thể lưu phần có hiệu lực ngay."),
      ).toBeVisible({ timeout: 15_000 });

      // 2. Business error path: creating a second pending CR returns CATALOG_CHANGE_REQUEST_ALREADY_PENDING
      const dupRes = await orgApi.post(
        `/api/dev-gateway/api/v1/organizations/current/events/${encodeURIComponent(eventId)}/change-requests`,
        {
          data: {
            name: { vi: `${eventName} Duplicate`, en: `${eventName} Duplicate` },
            reason: "Duplicate CR should fail",
          },
        },
      );
      expect(dupRes.status()).toBe(409);
      const dupJson = (await dupRes.json()) as { error?: { code?: string }; code?: string };
      expect(dupJson.error?.code ?? dupJson.code).toBe("CATALOG_CHANGE_REQUEST_ALREADY_PENDING");

      // 3. Admin reviews diff, claims, releases (b5), re-claims, and approves
      const adminContext = await browser.newContext({ storageState: ADMIN_AUTH });
      const adminPage = await adminContext.newPage();
      const assertAdminClean = attachSecondaryGuards(adminPage);
      try {
        const countsPromise = adminPage.waitForResponse(
          (res) =>
            res.request().method() === "GET" &&
            res.url().includes("/api/v1/admin/event-review-counts") &&
            res.status() === 200,
        );
        await adminPage.goto(`${baseURL}/vi/admin/event-reviews?tab=CHANGE_SUBMITTED`);
        const countsRes = await countsPromise;
        const countsJson = (await countsRes.json()) as {
          data?: { eventChangeRequests?: { pending?: number; overdue?: number } };
        };
        expect(countsJson.data?.eventChangeRequests?.pending ?? 0).toBeGreaterThanOrEqual(1);
        expect(typeof countsJson.data?.eventChangeRequests?.overdue).toBe("number");

        await adminPage.goto(`${baseURL}/vi/admin/event-reviews/${crId}`);
        await expect(adminPage.getByText(reason)).toBeVisible({ timeout: 15_000 });
        await expect(adminPage.getByText("[Đã đổi]")).toBeVisible();
        await expect(adminPage.getByText(updatedName).first()).toBeVisible();
        await expect(adminPage.getByText("4.650")).toHaveCount(0);
        // D6: "Yêu cầu bổ sung" must stay hidden
        await expect(adminPage.getByRole("button", { name: /Yêu cầu bổ sung/i })).toHaveCount(0);

        // Claim (API 16)
        const claimPromise = adminPage.waitForResponse(
          (res) =>
            res.request().method() === "POST" &&
            res.url().includes(`/admin/event-change-requests/${crId}/claim`) &&
            res.status() === 200,
        );
        await adminPage.getByRole("button", { name: "Nhận xử lý hồ sơ" }).click();
        await claimPromise;
        await expect(adminPage.getByRole("button", { name: "Trả về hàng đợi" })).toBeVisible();

        // Release (b5)
        const releasePromise = adminPage.waitForResponse(
          (res) =>
            res.request().method() === "POST" &&
            res.url().includes(`/admin/event-change-requests/${crId}/release`) &&
            res.status() === 200,
        );
        await adminPage.getByRole("button", { name: "Trả về hàng đợi" }).click();
        await releasePromise;
        await expect(adminPage.getByRole("button", { name: "Nhận xử lý hồ sơ" })).toBeVisible();

        // Re-claim and approve (API 17)
        const reclaimPromise = adminPage.waitForResponse(
          (res) =>
            res.request().method() === "POST" &&
            res.url().includes(`/admin/event-change-requests/${crId}/claim`) &&
            res.status() === 200,
        );
        await adminPage.getByRole("button", { name: "Nhận xử lý hồ sơ" }).click();
        await reclaimPromise;

        await adminPage.getByRole("button", { name: "Duyệt thay đổi" }).click();
        const approveDialog = adminPage.getByRole("alertdialog");
        await expect(approveDialog).toBeVisible();

        const approvePromise = adminPage.waitForResponse(
          (res) =>
            res.request().method() === "POST" &&
            res.url().includes(`/admin/event-change-requests/${crId}/approve`) &&
            res.status() === 200,
        );
        await approveDialog.getByRole("button", { name: "Xác nhận duyệt thay đổi" }).click();
        await approvePromise;

        await expect(adminPage.getByText("Phí sàn đã chốt:")).toBeVisible({ timeout: 15_000 });
        assertAdminClean();
      } finally {
        await adminContext.close();
      }

      // 4. Org reloads event profile and sees the approved name
      await page.goto(`/vi/org/events/${eventId}`);
      await expect(page.getByRole("heading", { name: updatedName })).toBeVisible({ timeout: 15_000 });
    } finally {
      await orgApi.dispose();
      await adminApi.dispose();
    }
  });

  test.describe("Hủy CR & Admin từ chối CR", () => {
    test.use({ storageState: ADMIN_AUTH });

    test("BTC hủy CR đang chờ (API 13) và Admin từ chối CR trên UI (API 18)", async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(90_000);
      const orgApi = await createBffContext(baseURL!, ORG_MANAGER_AUTH);
      const adminApi = await createBffContext(baseURL!, ADMIN_AUTH);
      const { eventId, eventName } = await createApprovedEvent(orgApi, adminApi, "b5-cancel-reject");
      const crBase = `/api/dev-gateway/api/v1/organizations/current/events/${encodeURIComponent(eventId)}/change-requests`;

      try {
        // Create & cancel CR1 (API 10, 11, 12, 13)
        const cr1Res = await orgApi.post(crBase, {
          data: {
            name: { vi: `${eventName} Cancel`, en: `${eventName} Cancel` },
            reason: "e2e-b5-will-cancel",
          },
        });
        expect(cr1Res.status()).toBe(201);
        const cr1Id = ((await cr1Res.json()) as { data?: { id?: string } }).data?.id;
        expect(cr1Id).toBeTruthy();

        const detailRes = await orgApi.get(`${crBase}/${encodeURIComponent(cr1Id!)}`);
        expect(detailRes.status()).toBe(200);

        const cancelRes = await orgApi.delete(`${crBase}/${encodeURIComponent(cr1Id!)}`);
        expect(cancelRes.status()).toBe(200);
        const cancelJson = (await cancelRes.json()) as { data?: { status?: string } };
        expect(cancelJson.data?.status).toBe("CANCELLED");

        // Create CR2 and reject via Admin UI
        const cr2Res = await orgApi.post(crBase, {
          data: {
            name: { vi: `${eventName} Reject`, en: `${eventName} Reject` },
            reason: "e2e-b5-will-reject",
          },
        });
        expect(cr2Res.status()).toBe(201);
        const cr2Id = ((await cr2Res.json()) as { data?: { id?: string } }).data?.id;
        expect(cr2Id).toBeTruthy();

        await page.goto(`/vi/admin/event-reviews/${cr2Id}`);
        await expect(page.getByText("e2e-b5-will-reject")).toBeVisible({ timeout: 15_000 });

        const claimPromise = page.waitForResponse(
          (res) =>
            res.request().method() === "POST" &&
            res.url().includes(`/admin/event-change-requests/${cr2Id}/claim`) &&
            res.status() === 200,
        );
        await page.getByRole("button", { name: "Nhận xử lý hồ sơ" }).click();
        await claimPromise;

        await page.getByRole("button", { name: "Từ chối thay đổi" }).click();
        const rejectDialog = page.getByRole("alertdialog");
        await expect(rejectDialog).toBeVisible();
        await rejectDialog.getByRole("radio").first().check();
        const rejectNote = `e2e-b5-reject-note-${uniqueSuffix()}`;
        await rejectDialog.locator("textarea").fill(rejectNote);

        const rejectPromise = page.waitForResponse(
          (res) =>
            res.request().method() === "POST" &&
            res.url().includes(`/admin/event-change-requests/${cr2Id}/reject`) &&
            res.status() === 200,
        );
        await rejectDialog.getByRole("button", { name: "Từ chối thay đổi" }).click();
        await rejectPromise;

        await expect(page.getByText(rejectNote)).toBeVisible({ timeout: 15_000 });
      } finally {
        await orgApi.dispose();
        await adminApi.dispose();
      }
    });
  });
});

test.describe("B6: Tạm dừng / mở bán, admin pause, gỡ nội dung (API 19-23)", () => {
  test.describe("Tạm dừng / mở bán + lỗi CATALOG_EVENT_PAUSED_BY_ADMIN_FORBIDDEN", () => {
    test.use({ storageState: ORG_MANAGER_AUTH });

    test("BTC tạm dừng & mở bán lại qua API thật; khi Admin pause, BTC mở bán lại trên UI bị chặn CATALOG_EVENT_PAUSED_BY_ADMIN_FORBIDDEN", async ({
      page,
      baseURL,
      expectApiError,
    }) => {
      test.setTimeout(90_000);
      const orgApi = await createBffContext(baseURL!, ORG_MANAGER_AUTH);
      const adminApi = await createBffContext(baseURL!, ADMIN_AUTH);
      const { eventId, eventName } = await createApprovedEvent(orgApi, adminApi, "b6-pause");

      try {
        // 1. Org pauses sales (API 19) -> UI shows SALE_PAUSED and "Mở bán lại"
        const orgPauseRes = await orgApi.post(
          `/api/dev-gateway/api/v1/organizations/current/events/${encodeURIComponent(eventId)}/sales-pause`,
          { data: { reason: "e2e-b6-org-pause" } },
        );
        expect(orgPauseRes.status(), await orgPauseRes.text()).toBe(200);
        const orgPauseJson = (await orgPauseRes.json()) as { data?: { isSalePaused?: boolean } };
        expect(orgPauseJson.data?.isSalePaused).toBe(true);

        await page.goto(`/vi/org/events/${eventId}`);
        await expect(page.getByRole("heading", { name: eventName })).toBeVisible({ timeout: 15_000 });
        const resumeBtn = page.getByRole("button", { name: "Mở bán lại" });
        await expect(resumeBtn).toBeVisible();

        // 2. Org resumes sales from UI (API 20)
        await resumeBtn.click();
        const resumeDialog = page.getByRole("alertdialog");
        await expect(resumeDialog).toBeVisible();

        const orgResumePromise = page.waitForResponse(
          (res) =>
            res.request().method() === "DELETE" &&
            res.url().includes(`/organizations/current/events/${eventId}/sales-pause`) &&
            res.status() === 200,
        );
        await resumeDialog.getByRole("button", { name: "Mở bán lại" }).click();
        await orgResumePromise;
        await expect(resumeDialog).toBeHidden({ timeout: 10_000 });

        // 3. Admin forces emergency sales pause (API 21)
        const adminPauseRes = await adminApi.post(
          `/api/dev-gateway/api/v1/admin/events/${encodeURIComponent(eventId)}/sales-pause`,
          { data: { reason: "e2e-b6-admin-emergency-pause" } },
        );
        expect(adminPauseRes.status(), await adminPauseRes.text()).toBe(200);
        const adminPauseJson = (await adminPauseRes.json()) as {
          data?: { isSalePaused?: boolean; pausedByRole?: string };
        };
        expect(adminPauseJson.data?.isSalePaused).toBe(true);
        expect(adminPauseJson.data?.pausedByRole).toBe("PLATFORM_ADMIN");

        // 4. Org tries to resume from UI -> BE blocks with 403 CATALOG_EVENT_PAUSED_BY_ADMIN_FORBIDDEN
        await page.reload();
        const blockedResumeBtn = page.getByRole("button", { name: "Mở bán lại" });
        await expect(blockedResumeBtn).toBeVisible({ timeout: 15_000 });
        await blockedResumeBtn.click();

        const blockedDialog = page.getByRole("alertdialog");
        await expect(blockedDialog).toBeVisible();

        expectApiError("CATALOG_EVENT_PAUSED_BY_ADMIN_FORBIDDEN");
        const forbiddenPromise = page.waitForResponse(
          (res) =>
            res.request().method() === "DELETE" &&
            res.url().includes(`/organizations/current/events/${eventId}/sales-pause`) &&
            res.status() === 403,
        );
        await blockedDialog.getByRole("button", { name: "Mở bán lại" }).click();
        await forbiddenPromise;

        await expect(
          blockedDialog.getByText(
            "Sự kiện đang bị quản trị viên Tickeasy tạm dừng bán vé nên ban tổ chức không thể tự mở bán lại.",
          ),
        ).toBeVisible({ timeout: 10_000 });
        await blockedDialog.getByRole("button", { name: "Giữ tạm dừng" }).click();

        // 5. Admin lifts the emergency pause (API 22)
        const adminResumeRes = await adminApi.delete(
          `/api/dev-gateway/api/v1/admin/events/${encodeURIComponent(eventId)}/sales-pause`,
        );
        expect(adminResumeRes.status(), await adminResumeRes.text()).toBe(200);
        const adminResumeJson = (await adminResumeRes.json()) as { data?: { isSalePaused?: boolean } };
        expect(adminResumeJson.data?.isSalePaused).toBe(false);
      } finally {
        await orgApi.dispose();
        await adminApi.dispose();
      }
    });
  });

  test.describe("Admin gỡ nội dung vi phạm (API 23)", () => {
    test.use({ storageState: ADMIN_AUTH });

    test("Admin gỡ banner và mô tả vi phạm trên màn chi tiết sự kiện đã duyệt", async ({
      page,
      baseURL,
    }) => {
      test.setTimeout(90_000);
      const orgApi = await createBffContext(baseURL!, ORG_MANAGER_AUTH);
      const adminApi = await createBffContext(baseURL!, ADMIN_AUTH);
      const { eventId, eventName } = await createApprovedEvent(orgApi, adminApi, "b6-moderation");

      try {
        await page.goto(`/vi/admin/event-reviews/${eventId}`);
        await expect(page.getByRole("heading", { name: eventName })).toBeVisible({ timeout: 15_000 });

        // Remove banner (API 23: targetFields = ["bannerUrl"])
        await page.getByRole("button", { name: "Gỡ banner vi phạm" }).click();
        const bannerDialog = page.getByRole("alertdialog");
        await expect(bannerDialog).toBeVisible();
        await bannerDialog.locator("textarea").fill("e2e-b6-banner-violation");

        const removeBannerPromise = page.waitForResponse(
          (res) =>
            res.request().method() === "POST" &&
            res.url().includes(`/admin/events/${eventId}/content-removals`) &&
            res.status() === 200,
        );
        await bannerDialog.getByRole("button", { name: "Xác nhận gỡ banner" }).click();
        const bannerRes = await removeBannerPromise;
        const bannerJson = (await bannerRes.json()) as { data?: { removedFields?: string[] } };
        expect(bannerJson.data?.removedFields).toContain("bannerUrl");
        await expect(page.getByText("Chưa có banner sự kiện")).toBeVisible({ timeout: 15_000 });

        // Remove description (API 23: targetFields = ["description"])
        await page.getByRole("button", { name: "Gỡ mô tả vi phạm" }).click();
        const descDialog = page.getByRole("alertdialog");
        await expect(descDialog).toBeVisible();
        await descDialog.locator("textarea").fill("e2e-b6-description-violation");

        const removeDescPromise = page.waitForResponse(
          (res) =>
            res.request().method() === "POST" &&
            res.url().includes(`/admin/events/${eventId}/content-removals`) &&
            res.status() === 200,
        );
        await descDialog.getByRole("button", { name: "Xác nhận gỡ mô tả" }).click();
        const descRes = await removeDescPromise;
        const descJson = (await descRes.json()) as { data?: { removedFields?: string[] } };
        expect(descJson.data?.removedFields).toContain("description");
        await expect(page.getByText("Mô tả sự kiện kiểm thử E2E B5/B6")).toHaveCount(0);
      } finally {
        await orgApi.dispose();
        await adminApi.dispose();
      }
    });
  });
});
