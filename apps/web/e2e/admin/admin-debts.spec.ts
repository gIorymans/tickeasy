import path from "node:path";
import { test, expect } from "../fixtures/guard";
import {
  cleanupE2eSettlement,
  seedE2eDebt,
  type SeededE2eDebt,
} from "../helpers/seed-settlement";

const AUTH_DIR = path.resolve(__dirname, "..", ".auth");
const ADMIN_AUTH = path.join(AUTH_DIR, "admin.json");

const MINIMAL_PDF_PROOF = {
  name: "e2e-debt-proof.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from(
    "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n",
    "utf8",
  ),
};

function isDebtsListEndpoint(url: string): boolean {
  const { pathname } = new URL(url);
  return pathname.includes("/api/dev-gateway/") && pathname.endsWith("/admin/debts");
}

function isDebtDetailEndpoint(url: string, debtId: string): boolean {
  const { pathname } = new URL(url);
  return pathname.includes("/api/dev-gateway/") && pathname.endsWith(`/admin/debts/${debtId}`);
}

test.describe.serial("C6: Admin công nợ — danh sách, bộ lọc thật, ghi nhận/từ chối/xác nhận trả nợ", () => {
  test.use({ storageState: ADMIN_AUTH });

  let seeded: SeededE2eDebt;

  test.beforeAll(() => {
    seeded = seedE2eDebt({
      label: `e2e-${Date.now()}-c6`,
      debtAmount: 1_500_000,
    });
  });

  test.afterAll(() => {
    if (seeded?.settlementId) {
      cleanupE2eSettlement(seeded.settlementId);
    }
  });

  test("tải danh sách với bộ lọc tổ chức thật, hiển thị tên thật và hoàn tất vòng đời ghi nhận → từ chối → xác nhận", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    const listLoaded = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isDebtsListEndpoint(res.url()) &&
        res.status() === 200,
    );
    const orgsLoaded = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname.endsWith("/admin/organizations") &&
        res.status() === 200,
    );

    await page.goto("/admin/debts");
    await Promise.all([listLoaded, orgsLoaded]);

    // Bộ lọc tổ chức nạp dữ liệu thật từ /admin/organizations (có E2E Tickeasy Org)
    const orgSelect = page.locator("#filter-organizer");
    await expect(orgSelect).toBeVisible();
    await expect(orgSelect.locator(`option[value="${seeded.orgId}"]`)).toHaveText(
      seeded.organizerName,
    );

    // Hàng công nợ hiển thị tên tổ chức, tên sự kiện và mã kỳ quyết toán thật (không phải UUID thô)
    const row = page.locator("tr", { hasText: seeded.eventNameVi });
    await expect(row).toBeVisible();
    await expect(row).toContainText(seeded.organizerName);
    await expect(row).toContainText(seeded.settlementNumber);

    // Mở trang chi tiết công nợ
    const detailLoaded = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isDebtDetailEndpoint(res.url(), seeded.debtId) &&
        res.status() === 200,
    );
    await page.goto(`/admin/debts/${seeded.debtId}`);
    await detailLoaded;

    await expect(page.getByRole("heading", { name: seeded.organizerName })).toBeVisible();
    await expect(page.getByText(seeded.eventNameVi).first()).toBeVisible();
    await expect(page.getByText(seeded.settlementNumber).first()).toBeVisible();

    const suffix = Date.now().toString(36).toUpperCase();

    // 1. Ghi nhận thanh toán lần 1 (multipart kèm proof PDF) → Từ chối khoản thanh toán
    const rejectRef = `E2E-DEBT-REJ-${suffix}`;
    await page.getByRole("button", { name: "Tất toán toàn bộ" }).first().click();
    const recordDialog = page.getByRole("alertdialog");
    await expect(recordDialog).toBeVisible();

    await recordDialog.locator("#pay-detail-ref").fill(rejectRef);
    await recordDialog.locator("#pay-detail-note").fill("Đợt thử nghiệm để kiểm tra từ chối");
    await recordDialog.locator("#pay-detail-proof").setInputFiles(MINIMAL_PDF_PROOF);
    await recordDialog.getByRole("button", { name: "Tiếp tục xác nhận" }).click();

    const recordRes1 = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname.endsWith(`/admin/debts/${seeded.debtId}/payments`) &&
        res.status() === 201,
    );
    await recordDialog.getByRole("button", { name: /Xác nhận ghi nhận/i }).click();
    const createdPayment1 = (await (await recordRes1).json()) as { data?: { id?: string } };
    const payment1Id = createdPayment1.data?.id;
    expect(payment1Id).toBeTruthy();

    const paymentRow1 = page.locator("tr", { hasText: rejectRef });
    await expect(paymentRow1).toBeVisible();

    // Từ chối khoản thanh toán vừa ghi nhận
    await paymentRow1.getByRole("button", { name: "Từ chối" }).click();
    const rejectDialog = page.getByRole("alertdialog");
    await expect(rejectDialog).toBeVisible();
    await rejectDialog.locator("textarea").fill("Chứng từ chưa khớp nội dung chuyển khoản");

    const rejectRes = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname.endsWith(`/admin/debt-payments/${payment1Id}/rejections`) &&
        res.status() === 200,
    );
    await rejectDialog.getByRole("button", { name: "Từ chối" }).click();
    await rejectRes;

    await expect(paymentRow1).toContainText("Chứng từ chưa khớp nội dung chuyển khoản");

    // 2. Ghi nhận thanh toán lần 2 (multipart kèm proof PDF) → Xác nhận đối soát → PAID
    const verifyRef = `E2E-DEBT-OK-${suffix}`;
    await page.getByRole("button", { name: "Tất toán toàn bộ" }).first().click();
    const recordDialog2 = page.getByRole("alertdialog");
    await expect(recordDialog2).toBeVisible();

    await recordDialog2.locator("#pay-detail-ref").fill(verifyRef);
    await recordDialog2.locator("#pay-detail-note").fill("Chứng từ hợp lệ đầy đủ");
    await recordDialog2.locator("#pay-detail-proof").setInputFiles(MINIMAL_PDF_PROOF);
    await recordDialog2.getByRole("button", { name: "Tiếp tục xác nhận" }).click();

    const recordRes2 = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname.endsWith(`/admin/debts/${seeded.debtId}/payments`) &&
        res.status() === 201,
    );
    await recordDialog2.getByRole("button", { name: /Xác nhận ghi nhận/i }).click();
    const createdPayment2 = (await (await recordRes2).json()) as { data?: { id?: string } };
    const payment2Id = createdPayment2.data?.id;
    expect(payment2Id).toBeTruthy();

    const paymentRow2 = page.locator("tr", { hasText: verifyRef });
    await expect(paymentRow2).toBeVisible();

    const verifyRes = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname.endsWith(`/admin/debt-payments/${payment2Id}/verify`) &&
        res.status() === 200,
    );
    await paymentRow2.getByRole("button", { name: "Xác nhận" }).click();
    await verifyRes;

    await expect(page.getByText("Đã hoàn thành thu hồi 100% công nợ")).toBeVisible();
  });

  test("hiển thị đúng lỗi nghiệp vụ khi số tiền không khớp (ANALYTICS_DEBT_PAYMENT_AMOUNT_MISMATCH) và khi công nợ không tồn tại (404)", async ({
    page,
    expectApiError,
  }) => {
    test.setTimeout(90_000);

    const extraDebt = seedE2eDebt({
      label: `e2e-${Date.now()}-c6-err`,
      debtAmount: 1_000_000,
    });

    try {
      const detailLoaded = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          isDebtDetailEndpoint(res.url(), extraDebt.debtId) &&
          res.status() === 200,
      );
      await page.goto(`/admin/debts/${extraDebt.debtId}`);
      await detailLoaded;

      // Mở modal ở chế độ trả theo đợt (50% = 500.000) → BE trả ANALYTICS_DEBT_PAYMENT_AMOUNT_MISMATCH
      expectApiError("ANALYTICS_DEBT_PAYMENT_AMOUNT_MISMATCH");
      await page.getByRole("button", { name: "Ghi nhận đợt trả" }).first().click();
      const dialog = page.getByRole("alertdialog");
      await expect(dialog).toBeVisible();

      await dialog.locator("#pay-detail-ref").fill(`E2E-MISMATCH-${Date.now().toString(36)}`);
      await dialog.locator("#pay-detail-proof").setInputFiles(MINIMAL_PDF_PROOF);
      await dialog.getByRole("button", { name: "Tiếp tục xác nhận" }).click();

      const mismatchRes = page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname.endsWith(`/admin/debts/${extraDebt.debtId}/payments`) &&
          res.status() >= 400 &&
          res.status() < 500,
      );
      await dialog.getByRole("button", { name: /Xác nhận ghi nhận/i }).click();
      const mismatchBody = (await (await mismatchRes).json()) as { code?: string };
      expect(mismatchBody.code).toBe("ANALYTICS_DEBT_PAYMENT_AMOUNT_MISMATCH");

      await expect(
        dialog.getByText("Số tiền thanh toán phải bằng đúng số nợ còn lại."),
      ).toBeVisible();

      // Kiểm tra 404 với debtId không tồn tại
      const missingId = "00000000-0000-4000-8000-000000000000";
      expectApiError("ANALYTICS_DEBT_NOT_FOUND");
      const notFoundRes = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          isDebtDetailEndpoint(res.url(), missingId) &&
          res.status() === 404,
      );
      await page.goto(`/admin/debts/${missingId}`);
      await notFoundRes;
      await expect(
        page.getByText("Chưa tải được thông tin công nợ. Vui lòng thử lại."),
      ).toBeVisible();
    } finally {
      cleanupE2eSettlement(extraDebt.settlementId);
    }
  });
});
