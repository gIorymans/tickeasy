import path from "node:path";
import { formatDisplayCode } from "../../src/lib/format/display-code";
import { test, expect } from "../fixtures/guard";
import {
  cleanupE2eRefundBatch,
  seedE2eRefundBatch,
  type SeededE2eRefundBatch,
} from "../helpers/seed-refund-batch";

const AUTH_DIR = path.resolve(__dirname, "..", ".auth");
const ADMIN_AUTH = path.join(AUTH_DIR, "admin.json");

function isRefundBatchEndpoint(url: string, batchId: string): boolean {
  const { pathname } = new URL(url);
  return (
    pathname.includes("/api/dev-gateway/") &&
    pathname.endsWith(`/admin/refund-batches/${batchId}`)
  );
}

test.describe.serial("C7: Admin lô hoàn tiền — xem tiến độ, tra theo refundRequestId & thử lại item cần xử lý", () => {
  test.use({ storageState: ADMIN_AUTH });

  let seeded: SeededE2eRefundBatch;

  test.beforeAll(() => {
    seeded = seedE2eRefundBatch({
      label: `e2e-${Date.now()}-c7`,
    });
  });

  test.afterAll(() => {
    if (seeded?.refundBatchId) {
      cleanupE2eRefundBatch(seeded.refundBatchId);
    }
  });

  test("hiển thị tiến độ lô hoàn tiền thật, tra được theo refundRequestId và gọi thử lại item ACTION_REQUIRED", async ({
    page,
  }) => {
    test.setTimeout(120_000);

    const batchLoaded = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isRefundBatchEndpoint(res.url(), seeded.refundBatchId) &&
        res.status() === 200,
    );

    await page.goto(`/admin/refund-batches/${seeded.refundBatchId}`);
    await batchLoaded;

    // Xác nhận API tra theo refundRequestId (dùng trong RefundRequestReviewPage) trả đúng lô
    const byRequestRes = await page.request.get(
      `/api/dev-gateway/api/v1/admin/refund-batches?refundRequestId=${encodeURIComponent(seeded.refundRequestId)}`,
    );
    expect(byRequestRes.status()).toBe(200);
    const byRequestBody = (await byRequestRes.json()) as {
      data?: { refundBatchId?: string; totalItems?: number };
    };
    expect(byRequestBody.data?.refundBatchId).toBe(seeded.refundBatchId);
    expect(byRequestBody.data?.totalItems).toBe(2);

    // Xác nhận hiển thị tiêu đề, trạng thái và bảng các khoản hoàn tiền
    await expect(page.getByText(formatDisplayCode("refundBatch", seeded.refundBatchId))).toBeVisible();
    await expect(page.getByText("EVENT_CANCELLED")).toBeVisible();

    const succeededRow = page.locator("tr", { hasText: formatDisplayCode("order", seeded.succeededOrderId) });
    await expect(succeededRow).toBeVisible();
    await expect(succeededRow).toContainText("Đã hoàn tiền");
    await expect(succeededRow.getByRole("button", { name: "Thử lại" })).toHaveCount(0);

    const actionRequiredRow = page.locator("tr", { hasText: formatDisplayCode("order", seeded.actionRequiredOrderId) });
    await expect(actionRequiredRow).toBeVisible();
    await expect(actionRequiredRow).toContainText("Cần xử lý");
    await expect(actionRequiredRow).toContainText("PROVIDER_MANUAL_INTERVENTION_REQUIRED");

    // Bấm Thử lại item ACTION_REQUIRED → xác nhận POST .../retry trả 200 và manualRetryCount tăng lên 1
    const retryResPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname.endsWith(
          `/admin/refund-batches/${seeded.refundBatchId}/items/${seeded.actionRequiredItemId}/retry`,
        ) &&
        res.status() === 200,
    );
    await actionRequiredRow.getByRole("button", { name: "Thử lại" }).click();
    const retryRes = await retryResPromise;
    const retryBody = (await retryRes.json()) as {
      data?: { itemId?: string; manualRetryCount?: number };
    };
    expect(retryBody.data?.itemId).toBe(seeded.actionRequiredItemId);
    expect(retryBody.data?.manualRetryCount).toBe(1);
  });

  test("hiển thị thông báo lỗi khi mã lô hoàn tiền không tồn tại (BOOKING_REFUND_BATCH_NOT_FOUND)", async ({
    page,
    expectApiError,
  }) => {
    const missingBatchId = "00000000-0000-4000-8000-000000000000";
    expectApiError("BOOKING_REFUND_BATCH_NOT_FOUND");

    const notFoundRes = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        isRefundBatchEndpoint(res.url(), missingBatchId) &&
        res.status() === 404,
    );

    await page.goto(`/admin/refund-batches/${missingBatchId}`);
    const response = await notFoundRes;
    const body = (await response.json()) as { code?: string };
    expect(body.code).toBe("BOOKING_REFUND_BATCH_NOT_FOUND");

    await expect(
      page.getByText("Chưa tải được lô hoàn tiền. Kiểm tra mã lô và thử lại."),
    ).toBeVisible();
  });
});
