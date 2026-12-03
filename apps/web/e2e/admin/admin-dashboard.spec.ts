import path from "node:path";
import { test, expect } from "../fixtures/guard";

const AUTH_DIR = path.resolve(__dirname, "..", ".auth");
const ADMIN_AUTH = path.join(AUTH_DIR, "admin.json");

function isDashboardEndpoint(url: string, endpoint: "summary" | "gmv" | "top-events"): boolean {
  return new URL(url).pathname.endsWith(`/admin/dashboard/${endpoint}`);
}

test.describe("C4: Admin dashboard — tổng quan GMV, kỳ thời gian và top sự kiện", () => {
  test.use({ storageState: ADMIN_AUTH });

  test("tải số liệu thật từ Analytics, đổi kỳ 7 ngày và chặn khoảng ngày tùy chọn sai", async ({
    page,
    guard,
  }) => {
    test.setTimeout(120_000);

    const summaryLoaded = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isDashboardEndpoint(res.url(), "summary") &&
        res.status() === 200,
    );
    const gmvLoaded = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isDashboardEndpoint(res.url(), "gmv") &&
        res.status() === 200,
    );
    const topEventsLoaded = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isDashboardEndpoint(res.url(), "top-events") &&
        res.status() === 200,
    );

    await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Tổng quan" })).toBeVisible({ timeout: 30_000 });
    expect((await summaryLoaded).status()).toBe(200);
    expect((await gmvLoaded).status()).toBe(200);
    expect((await topEventsLoaded).status()).toBe(200);

    // Metric strip renders all 6 real metrics.
    const metricsRegion = page.getByRole("region", { name: "Chỉ số của kỳ" });
    await expect(metricsRegion).toBeVisible();
    for (const label of [
      "GMV",
      "Ban tổ chức đang hoạt động",
      "Sự kiện đang bán",
      "Vé bán",
      "Doanh thu phí nền tảng",
      "Vé hoàn",
    ]) {
      await expect(metricsRegion.getByText(label, { exact: true })).toBeVisible();
    }

    // GMV section and Top events section render cleanly.
    await expect(page.getByRole("heading", { name: "GMV theo thời gian" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Top sự kiện theo GMV" })).toBeVisible();

    const showTableButton = page.getByRole("button", { name: "Xem dạng bảng" });
    if (await showTableButton.isVisible()) {
      await showTableButton.click();
      await expect(page.getByRole("button", { name: "Xem dạng biểu đồ" })).toBeVisible();
      await expect(page.getByRole("table", { name: "GMV theo thời gian, kỳ này và kỳ trước" })).toBeVisible();
      await page.getByRole("button", { name: "Xem dạng biểu đồ" }).click();
    }

    // Switch period to 7 days and confirm real Analytics requests succeed.
    const summary7d = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isDashboardEndpoint(res.url(), "summary") &&
        res.status() === 200,
    );
    const gmv7d = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isDashboardEndpoint(res.url(), "gmv") &&
        res.status() === 200,
    );
    const topEvents7d = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isDashboardEndpoint(res.url(), "top-events") &&
        res.status() === 200,
    );
    await page.getByRole("button", { name: "7 ngày", exact: true }).click();
    await expect(page).toHaveURL(/period=7d/);
    expect((await summary7d).status()).toBe(200);
    expect((await gmv7d).status()).toBe(200);
    expect((await topEvents7d).status()).toBe(200);

    // Custom range validation: from > to shows inline error without firing invalid dashboard call.
    const customSummaryLoaded = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isDashboardEndpoint(res.url(), "summary") &&
        res.status() === 200,
    );
    const customGmvLoaded = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isDashboardEndpoint(res.url(), "gmv") &&
        res.status() === 200,
    );
    const customTopLoaded = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isDashboardEndpoint(res.url(), "top-events") &&
        res.status() === 200,
    );
    await page.getByRole("button", { name: "Tùy chọn", exact: true }).click();
    const fromInput = page.getByLabel("Từ ngày");
    const toInput = page.getByLabel("Đến ngày");
    await expect(fromInput).toBeVisible();
    await expect(toInput).toBeVisible();
    await Promise.all([customSummaryLoaded, customGmvLoaded, customTopLoaded]);

    await fromInput.fill("2026-11-20");
    await toInput.fill("2026-11-10");
    const countBeforeInvalid = guard
      .getApiRecords()
      .filter((record) => record.url.includes("/admin/dashboard/")).length;
    await page.getByRole("button", { name: "Áp dụng", exact: true }).click();

    await expect(
      page.getByRole("alert").filter({ hasText: "Ngày bắt đầu phải trước hoặc bằng ngày kết thúc." }),
    ).toBeVisible();
    await page.waitForTimeout(300);
    const countAfterInvalid = guard
      .getApiRecords()
      .filter((record) => record.url.includes("/admin/dashboard/")).length;
    expect(countAfterInvalid).toBe(countBeforeInvalid);
    expect(
      guard.getApiRecords().filter((record) => record.url.includes("from=2026-11-20")),
    ).toHaveLength(0);
  });
});

test.describe("C4 — Bảo vệ quyền truy cập", () => {
  test.use({ storageState: path.join(AUTH_DIR, "buyer.json") });

  test("buyer vào /admin/dashboard bị chặn 403 và không thấy trang tổng quan", async ({
    page,
    expectApiError,
  }) => {
    expectApiError("IDENTITY_PLATFORM_STAFF_REQUIRED");
    const staffProbe = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/platform-staff/me",
    );
    await page.goto("/admin/dashboard", { waitUntil: "domcontentloaded" });
    expect((await staffProbe).status()).toBe(403);
    await expect(page.getByRole("heading", { name: "Tổng quan" })).toBeHidden();
  });
});
