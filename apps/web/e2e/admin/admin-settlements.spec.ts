import path from "node:path";
import { test, expect } from "../fixtures/guard";
import {
  cleanupE2eSettlement,
  seedE2eSettlement,
  type SeededE2eSettlement,
} from "../helpers/seed-settlement";

const AUTH_DIR = path.resolve(__dirname, "..", ".auth");
const ADMIN_AUTH = path.join(AUTH_DIR, "admin.json");
const BUYER_AUTH = path.join(AUTH_DIR, "buyer.json");

function isSettlementsListEndpoint(url: string): boolean {
  return new URL(url).pathname.endsWith("/admin/settlements");
}

function isSettlementDetailEndpoint(url: string, settlementId: string): boolean {
  return new URL(url).pathname.endsWith(`/admin/settlements/${settlementId}`);
}

test.describe.serial("C5: Admin quyết toán — danh sách, bộ lọc thật, export & vòng đời duyệt/giải ngân", () => {
  test.use({ storageState: ADMIN_AUTH });

  let seeded: SeededE2eSettlement;

  test.beforeAll(() => {
    seeded = seedE2eSettlement({
      label: `e2e-${Date.now()}-c5`,
      grossAmount: 10_000_000,
      platformFeeAmount: 500_000,
      gatewayFeeAmount: 150_000,
    });
  });

  test.afterAll(() => {
    if (seeded?.settlementId) {
      cleanupE2eSettlement(seeded.settlementId);
    }
  });

  test("tải danh sách & bộ lọc thật, tìm theo mã quyết toán, xem drawer và xuất CSV", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    const listLoaded = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isSettlementsListEndpoint(res.url()) &&
        res.status() === 200,
    );
    const orgsLoaded = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname.endsWith("/admin/organizations") &&
        res.status() === 200,
    );
    const eventsLoaded = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname.endsWith("/admin/events") &&
        res.status() === 200,
    );

    await page.goto("/admin/settlements", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Quyết toán" })).toBeVisible({
      timeout: 30_000,
    });
    expect((await listLoaded).status()).toBe(200);
    expect((await orgsLoaded).status()).toBe(200);
    expect((await eventsLoaded).status()).toBe(200);

    // Real organizer filter options come from Identity (/admin/organizations).
    const organizerSelect = page.getByLabel("Ban tổ chức");
    await expect(
      organizerSelect.locator(`option[value="${seeded.orgId}"]`),
    ).toHaveText(seeded.organizerName);

    // Search by settlementNumber and verify snapshot names replace raw UUIDs.
    const searchLoaded = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isSettlementsListEndpoint(res.url()) &&
        res.url().includes(encodeURIComponent(seeded.settlementNumber)) &&
        res.status() === 200,
    );
    await page.getByRole("searchbox").fill(seeded.settlementNumber);
    await page.getByRole("button", { name: "Tìm kiếm" }).click();
    expect((await searchLoaded).status()).toBe(200);

    const row = page.locator("tbody tr", { hasText: seeded.settlementNumber }).first();
    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect(row).toContainText(seeded.eventNameVi);
    await expect(row).toContainText(seeded.organizerName);
    await expect(row).toContainText("9.350.000");

    // Quick-look drawer shows snapshot names and financial amounts.
    await row
      .getByRole("button", { name: `Chi tiết quyết toán nhanh ${seeded.settlementNumber}` })
      .click();
    const drawer = page.getByRole("dialog");
    await expect(drawer).toBeVisible();
    await expect(drawer).toContainText(seeded.eventNameVi);
    await expect(drawer).toContainText(seeded.organizerName);
    await expect(drawer).toContainText("9.350.000");
    await drawer.getByRole("button", { name: "Đóng" }).click();
    await expect(drawer).toBeHidden();

    // Server-side CSV export via POST /api/v1/admin/settlement-exports.
    const exportCreated = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname.endsWith("/admin/settlement-exports") &&
        res.status() === 201,
    );
    await page.getByRole("button", { name: "Xuất CSV tất cả" }).click();
    expect((await exportCreated).status()).toBe(201);
  });

  test("vòng đời chi tiết: ghi chú, tạm giữ, mở lại, duyệt, chi 2 đợt & bắt lỗi trùng mã tham chiếu", async ({
    page,
    expectApiError,
  }) => {
    test.setTimeout(120_000);

    const detailLoaded = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isSettlementDetailEndpoint(res.url(), seeded.settlementId) &&
        res.status() === 200,
    );

    await page.goto(`/admin/settlements/${seeded.settlementId}`, {
      waitUntil: "domcontentloaded",
    });
    expect((await detailLoaded).status()).toBe(200);

    await expect(page.getByRole("heading", { name: seeded.eventNameVi })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(seeded.settlementNumber).first()).toBeVisible();
    await expect(page.getByText(seeded.organizerName).first()).toBeVisible();
    await expect(page.getByRole("cell", { name: "VIP" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "GA Standard" })).toBeVisible();

    // 1. Add accountant note (POST .../notes -> 201)
    const noteText = `e2e-note-${Date.now()}`;
    const noteSaved = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname.endsWith(`/admin/settlements/${seeded.settlementId}/notes`) &&
        res.status() === 201,
    );
    const notesInput = page.getByRole("textbox", { name: "Ghi chú của kế toán" });
    await notesInput.fill(noteText);
    await page.getByRole("button", { name: "Lưu ghi chú" }).click();
    expect((await noteSaved).status()).toBe(201);
    await expect(notesInput).toHaveValue(noteText);

    // 2. Put on hold (POST .../holds -> 201)
    const holdCreated = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname.endsWith(`/admin/settlements/${seeded.settlementId}/holds`) &&
        res.status() === 201,
    );
    await page.getByRole("button", { name: "Tạm giữ giải ngân" }).click();
    const holdDialog = page.getByRole("alertdialog");
    await expect(holdDialog).toBeVisible();
    await holdDialog.getByRole("textbox").fill("e2e-hold-check");
    await holdDialog.getByRole("button", { name: "Tạm giữ giải ngân" }).click();
    expect((await holdCreated).status()).toBe(201);

    await expect(page.getByRole("button", { name: "Mở lại tạm giữ" })).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByRole("button", { name: "Duyệt chốt số liệu" })).toBeHidden();

    // 3. Release hold (DELETE .../holds/{holdId} -> 200)
    const holdReleased = page.waitForResponse(
      (res) =>
        res.request().method() === "DELETE" &&
        new URL(res.url()).pathname.includes(`/admin/settlements/${seeded.settlementId}/holds/`) &&
        res.status() === 200,
    );
    await page.getByRole("button", { name: "Mở lại tạm giữ" }).click();
    const releaseDialog = page.getByRole("alertdialog");
    await expect(releaseDialog).toBeVisible();
    await releaseDialog.getByRole("button", { name: "Xác nhận mở lại" }).click();
    expect((await holdReleased).status()).toBe(200);

    await expect(page.getByRole("button", { name: "Duyệt chốt số liệu" })).toBeVisible({
      timeout: 15_000,
    });

    // 4. Approve settlement (POST .../approve -> 200)
    const approved = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname.endsWith(`/admin/settlements/${seeded.settlementId}/approve`) &&
        res.status() === 200,
    );
    await page.getByRole("button", { name: "Duyệt chốt số liệu" }).click();
    const approveDialog = page.getByRole("alertdialog");
    await expect(approveDialog).toBeVisible();
    await approveDialog.getByRole("button", { name: "Xác nhận duyệt chốt" }).click();
    expect((await approved).status()).toBe(200);

    await expect(page.getByRole("button", { name: "Xác nhận đã chi" })).toBeVisible({
      timeout: 15_000,
    });

    // 5. Partial payout (POST .../payouts -> 201)
    const ref1 = `E2E-PAY-${Date.now()}-1`;
    const ref2 = `E2E-PAY-${Date.now()}-2`;
    const firstPayout = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname.endsWith(`/admin/settlements/${seeded.settlementId}/payouts`) &&
        res.status() === 201,
    );
    await page.getByRole("button", { name: "Xác nhận đã chi" }).click();
    const payoutDialog = page.getByRole("alertdialog", { name: "Xác nhận đã chi giải ngân" });
    await expect(payoutDialog).toBeVisible();
    await payoutDialog.getByLabel(/Số tiền thực chi/).fill("4000000");
    await payoutDialog.getByLabel(/Mã tham chiếu ngân hàng/).fill(ref1);
    await payoutDialog.getByRole("button", { name: "Xác nhận đã chi" }).click();
    expect((await firstPayout).status()).toBe(201);
    await expect(payoutDialog).toBeHidden();

    // Hold button must be hidden once PARTIALLY_PAID, and payout #1 appears in history.
    await expect(page.getByRole("button", { name: "Tạm giữ giải ngân" })).toBeHidden();
    await expect(page.getByText(ref1)).toBeVisible();

    // 6. Business error: duplicate bank transaction ref -> 409 ANALYTICS_SETTLEMENT_PAYOUT_REF_TAKEN
    expectApiError("ANALYTICS_SETTLEMENT_PAYOUT_REF_TAKEN");
    const dupPayout = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname.endsWith(`/admin/settlements/${seeded.settlementId}/payouts`) &&
        res.status() === 409,
    );
    await page.getByRole("button", { name: "Xác nhận đã chi" }).click();
    await expect(payoutDialog).toBeVisible();
    await payoutDialog.getByLabel(/Số tiền thực chi/).fill("1000000");
    await payoutDialog.getByLabel(/Mã tham chiếu ngân hàng/).fill(ref1);
    await payoutDialog.getByRole("button", { name: "Xác nhận đã chi" }).click();
    expect((await dupPayout).status()).toBe(409);
    await expect(
      payoutDialog.getByText("Mã tham chiếu ngân hàng đã được dùng cho một giao dịch khác."),
    ).toBeVisible();

    // 7. Final payout for remaining 5,350,000 -> PAID
    const finalPayout = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname.endsWith(`/admin/settlements/${seeded.settlementId}/payouts`) &&
        res.status() === 201,
    );
    await payoutDialog.getByLabel(/Số tiền thực chi/).fill("5350000");
    await payoutDialog.getByLabel(/Mã tham chiếu ngân hàng/).fill(ref2);
    await payoutDialog.getByRole("button", { name: "Xác nhận đã chi" }).click();
    expect((await finalPayout).status()).toBe(201);
    await expect(payoutDialog).toBeHidden();

    await expect(
      page.getByRole("complementary").getByText("Đã thanh toán đủ toàn bộ doanh thu ròng."),
    ).toBeVisible({
      timeout: 15_000,
    });
    await expect(page.getByText(ref2)).toBeVisible();
  });
});

test.describe("C5 — Bảo vệ quyền truy cập", () => {
  test.use({ storageState: BUYER_AUTH });

  test("buyer vào /admin/settlements bị chặn 403 và không thấy danh sách quyết toán", async ({
    page,
    expectApiError,
  }) => {
    expectApiError("IDENTITY_PLATFORM_STAFF_REQUIRED");
    const staffProbe = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/platform-staff/me",
    );
    await page.goto("/admin/settlements", { waitUntil: "domcontentloaded" });
    expect((await staffProbe).status()).toBe(403);
    await expect(page.getByRole("heading", { name: "Quyết toán" })).toBeHidden();
  });
});
