import path from "node:path";
import { test, expect } from "../fixtures/guard";

const AUTH_DIR = path.resolve(__dirname, "..", ".auth");
const ADMIN_AUTH = path.join(AUTH_DIR, "admin.json");

function formatViCount(value: number): string {
  return new Intl.NumberFormat("vi-VN").format(value);
}

test.describe("C9: Admin Inbox — Việc cần xử lý ghép từ Identity, Catalog và Analytics", () => {
  test.use({ storageState: ADMIN_AUTH });

  test("hiển thị đủ 3 bảng với tổng số khớp API thật và điều hướng sang danh sách", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    const queueCountsRes = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/admin/queue-counts" &&
        res.status() === 200,
    );
    const orgAppsRes = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/admin/organizer-applications" &&
        res.status() === 200,
    );
    const legalChangesRes = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/admin/organization-change-requests" &&
        res.status() === 200,
    );
    const eventCountsRes = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname.endsWith("/admin/event-review-counts") &&
        res.status() === 200,
    );
    const eventSubsRes = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname.endsWith("/admin/event-submissions") &&
        res.status() === 200,
    );
    const settlementsCalculatedRes = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname.endsWith("/admin/settlements") &&
        new URL(res.url()).searchParams.get("status") === "CALCULATED" &&
        res.status() === 200,
    );
    const settlementsOnHoldRes = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname.endsWith("/admin/settlements") &&
        new URL(res.url()).searchParams.get("status") === "ON_HOLD" &&
        res.status() === 200,
    );
    const settlementsApprovedRes = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname.endsWith("/admin/settlements") &&
        new URL(res.url()).searchParams.get("status") === "APPROVED" &&
        res.status() === 200,
    );
    const settlementsPartialRes = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname.endsWith("/admin/settlements") &&
        new URL(res.url()).searchParams.get("status") === "PARTIALLY_PAID" &&
        res.status() === 200,
    );

    await page.goto("/admin", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { level: 1, name: "Việc cần xử lý" })).toBeVisible({
      timeout: 30_000,
    });

    const [
      queueCounts,
      orgApps,
      legalChanges,
      eventCounts,
      eventSubs,
      stlCalc,
      stlHold,
      stlApproved,
      stlPartial,
    ] = await Promise.all([
      queueCountsRes,
      orgAppsRes,
      legalChangesRes,
      eventCountsRes,
      eventSubsRes,
      settlementsCalculatedRes,
      settlementsOnHoldRes,
      settlementsApprovedRes,
      settlementsPartialRes,
    ]);

    expect(orgApps.status()).toBe(200);
    expect(legalChanges.status()).toBe(200);
    expect(eventSubs.status()).toBe(200);

    const queueJson = (await queueCounts.json()) as {
      data: {
        organizerApplications: { pending: number };
        organizationChangeRequests: { pending: number };
      };
    };
    const expectedOrgTotal =
      queueJson.data.organizerApplications.pending +
      queueJson.data.organizationChangeRequests.pending;

    const eventJson = (await eventCounts.json()) as {
      data: {
        eventSubmissions: { pending: number };
        eventChangeRequests: { pending: number };
      };
    };
    const expectedEventTotal =
      eventJson.data.eventSubmissions.pending + eventJson.data.eventChangeRequests.pending;

    const settlementTotals = await Promise.all(
      [stlCalc, stlHold, stlApproved, stlPartial].map(async (res) => {
        const json = (await res.json()) as { data: { totalElements: number } };
        return json.data.totalElements;
      }),
    );
    const expectedSettlementTotal = settlementTotals.reduce((sum, n) => sum + n, 0);

    // Panel 1: Organizer applications & legal changes
    const orgSection = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Hồ sơ ban tổ chức & thay đổi pháp lý chờ duyệt" }) });
    await expect(orgSection).toBeVisible();
    await expect(
      orgSection.getByRole("link", { name: `Xem tất cả ${formatViCount(expectedOrgTotal)}` }),
    ).toBeVisible();

    // Panel 2: Event submissions & change requests
    const eventSection = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Sự kiện mới & thay đổi quan trọng chờ duyệt" }) });
    await expect(eventSection).toBeVisible();
    await expect(
      eventSection.getByRole("link", { name: `Xem tất cả ${formatViCount(expectedEventTotal)}` }),
    ).toBeVisible();

    // Panel 3: Settlements
    const settlementSection = page
      .locator("section")
      .filter({ has: page.getByRole("heading", { name: "Quyết toán cần xử lý" }) });
    await expect(settlementSection).toBeVisible();
    await expect(
      settlementSection.getByRole("link", {
        name: `Xem tất cả ${formatViCount(expectedSettlementTotal)}`,
      }),
    ).toBeVisible();

    // No panel should show a load failure banner.
    await expect(page.getByText("Chưa thực hiện được. Kiểm tra kết nối mạng rồi thử lại.")).toHaveCount(0);

    // Clicking "Xem tất cả" on Panel 1 navigates to organizer applications queue.
    await orgSection
      .getByRole("link", { name: `Xem tất cả ${formatViCount(expectedOrgTotal)}` })
      .click();
    await expect(page).toHaveURL(/\/admin\/organizer-applications/);
  });
});

test.describe("C9 — Bảo vệ quyền truy cập", () => {
  test.use({ storageState: path.join(AUTH_DIR, "buyer.json") });

  test("buyer vào /admin bị chặn 403 và không thấy trang việc cần xử lý", async ({
    page,
    expectApiError,
  }) => {
    expectApiError("IDENTITY_PLATFORM_STAFF_REQUIRED");
    const staffProbe = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/platform-staff/me",
    );
    await page.goto("/admin", { waitUntil: "domcontentloaded" });
    expect((await staffProbe).status()).toBe(403);
    await expect(page.getByRole("heading", { level: 1, name: "Việc cần xử lý" })).toBeHidden();
  });
});
