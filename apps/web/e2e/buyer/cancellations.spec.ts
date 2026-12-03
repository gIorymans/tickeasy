import { test, expect } from "../fixtures/guard";
import { createBffContext } from "../helpers/auth";
import {
  BUYER_AUTH,
  createEventWithPaidOrder,
  ensureFreshBffSession,
  loadE2eEnv,
  uniqueSuffix,
} from "../helpers/create-paid-order";

const GATEWAY = "/api/dev-gateway/api/v1";

/**
 * C1: buyer order cancellation flow (FR29, buyer-order-cancellation-flow) against live Booking,
 * Payment and Ticketing services:
 * - TIERED policy: ticket detail -> quote -> keep/confirm dialog -> POST /cancellations (202) ->
 *   polling GET /cancellation until COMPLETED/CANCELLED -> ticket detail voided + 409 duplicate.
 * - NON_REFUNDABLE policy: blocked on ticket detail & /cancel + 422 BOOKING_CANCELLATION_REJECTED.
 * - Missing ticket: 404 TICKET_NOT_FOUND renders not-found message.
 */
test.describe("C1: người mua hủy đơn hàng", () => {
  test.use({ storageState: BUYER_AUTH });

  test.beforeEach(async ({ page }) => {
    const env = loadE2eEnv();
    await ensureFreshBffSession(page.request, env.buyerEmail, env.buyerPassword);
  });

  test("chính sách TIERED: xem quote, giữ vé rồi xác nhận hủy, tự cập nhật đã hoàn tiền và khóa vé", async ({
    page,
    baseURL,
    expectApiError,
  }) => {
    test.setTimeout(240_000);
    const paid = await createEventWithPaidOrder(baseURL!, "c1-tiered", {
      quantity: 2,
      refundPolicy: {
        type: "TIERED",
        tiers: [
          { minHoursBeforeSession: 72, refundRateBp: 8000 },
          { minHoursBeforeSession: 24, refundRateBp: 5000 },
        ],
      },
    });
    expect(paid.ticketIds).toHaveLength(2);
    const ticketId = paid.ticketIds[0];

    // Before the order is cancelled, GET /orders/{id}/cancellation legitimately returns 404.
    expectApiError("BOOKING_CANCELLATION_NOT_FOUND", { status: 404 });

    // 1. Ticket detail: "Chính sách hủy vé" loads live quote and offers "Yêu cầu hủy vé".
    await page.goto(`/vi/my-tickets/${ticketId}`);
    await expect(page.getByRole("heading", { name: paid.eventName, level: 1 })).toBeVisible({
      timeout: 30_000,
    });
    const cancelSection = page.getByRole("region", { name: "Chính sách hủy vé" });
    await expect(cancelSection).toBeVisible({ timeout: 30_000 });
    const requestCancelLink = cancelSection.getByRole("link", { name: "Yêu cầu hủy vé" });
    await expect(requestCancelLink).toBeVisible({ timeout: 30_000 });
    await requestCancelLink.click();

    // 2. Cancel quote screen: whole-order tickets + gateway-computed amounts and next tier.
    await page.waitForURL(new RegExp(`/my-tickets/${ticketId}/cancel$`), {
      timeout: 30_000,
      waitUntil: "commit",
    });
    await expect(page.getByRole("heading", { name: "Vé sẽ bị hủy" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByText(/2 vé dưới đây bị hủy cùng lúc/)).toBeVisible();
    await expect(page.getByText("250.000 ₫")).toHaveCount(2);

    const refundSection = page.getByRole("region", { name: "Số tiền hoàn" });
    await expect(refundSection).toBeVisible();
    await expect(refundSection.getByText("500.000 ₫")).toBeVisible();
    await expect(refundSection.getByText("80%")).toBeVisible();
    await expect(refundSection.getByText("100.000 ₫")).toBeVisible();
    await expect(refundSection.getByText("400.000 ₫")).toBeVisible();
    await expect(refundSection.getByText(/tỷ lệ hoàn giảm còn 50%/)).toBeVisible();

    // 3. Confirmation dialog: "Giữ vé" closes without cancelling, then confirm "Hủy vé".
    const openDialogButton = refundSection.getByRole("button", { name: "Yêu cầu hủy vé" });
    await openDialogButton.click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("heading", { name: "Hủy 2 vé trong đơn hàng?" })).toBeVisible();
    await expect(dialog.getByText(/400\.000\s*₫/)).toBeVisible();

    await dialog.getByRole("button", { name: "Giữ vé" }).click();
    await expect(dialog).toBeHidden();

    await openDialogButton.click();
    await expect(dialog).toBeVisible();
    const postPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        res.url().includes(`/orders/${paid.orderId}/cancellations`),
    );
    await dialog.getByRole("button", { name: "Hủy vé" }).click();
    const postResponse = await postPromise;
    expect([200, 202]).toContain(postResponse.status());

    // 4. Status screen polls GET /orders/{id}/cancellation until COMPLETED & PARTIALLY_REFUNDED.
    await expect(
      page.getByRole("heading", { name: "Đã hủy vé và hoàn tiền" }),
    ).toBeVisible({ timeout: 45_000 });
    await expect(page.getByText("Đã hoàn", { exact: true })).toBeVisible();
    await expect(page.getByText("Đã hủy", { exact: true })).toBeVisible();
    await expect(page.getByText("400.000 ₫").first()).toBeVisible();
    await expect(page.getByText("80%")).toBeVisible();

    // 5. Reloading /cancel shows the persisted cancellation status directly.
    await page.reload();
    await expect(
      page.getByRole("heading", { name: "Đã hủy vé và hoàn tiền" }),
    ).toBeVisible({ timeout: 30_000 });

    // 6. Back to ticket detail: ticket is voided ("Đã hủy") and cancellation section is gone.
    await page.getByRole("link", { name: "Xem vé" }).click();
    await page.waitForURL(new RegExp(`/my-tickets/${ticketId}$`), {
      timeout: 30_000,
      waitUntil: "commit",
    });
    await expect(page.getByText("Đã hủy", { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText("Vé đã bị hủy")).toBeVisible();
    await expect(page.getByRole("region", { name: "Chính sách hủy vé" })).toHaveCount(0);

    // 7. Duplicate cancellation with a new idempotency key is refused with 409.
    const env = loadE2eEnv();
    const buyerApi = await createBffContext(baseURL!, BUYER_AUTH);
    try {
      await ensureFreshBffSession(buyerApi, env.buyerEmail, env.buyerPassword);
      const duplicate = await buyerApi.post(`${GATEWAY}/orders/${paid.orderId}/cancellations`, {
        headers: { "Idempotency-Key": `e2e-dup-${uniqueSuffix()}` },
        data: {},
      });
      expect(duplicate.status()).toBe(409);
      const dupBody = (await duplicate.json()) as { code?: string };
      expect(dupBody.code).toBe("BOOKING_CANCELLATION_EXISTS");
    } finally {
      await buyerApi.dispose();
    }
  });

  test("chính sách NON_REFUNDABLE: chặn hủy ở chi tiết vé, trang /cancel và BE trả BOOKING_CANCELLATION_REJECTED", async ({
    page,
    baseURL,
    expectApiError,
  }) => {
    test.setTimeout(240_000);
    const paid = await createEventWithPaidOrder(baseURL!, "c1-nonref", { quantity: 1 });
    expect(paid.ticketIds).toHaveLength(1);
    const ticketId = paid.ticketIds[0];

    expectApiError("BOOKING_CANCELLATION_NOT_FOUND", { status: 404 });

    // 1. Ticket detail shows the non-refundable explanation and no cancel link.
    await page.goto(`/vi/my-tickets/${ticketId}`);
    await expect(page.getByRole("heading", { name: paid.eventName, level: 1 })).toBeVisible({
      timeout: 30_000,
    });
    const cancelSection = page.getByRole("region", { name: "Chính sách hủy vé" });
    await expect(cancelSection).toBeVisible({ timeout: 30_000 });
    await expect(
      cancelSection.getByText("Vé này không hủy được vì sự kiện áp dụng chính sách không hoàn tiền."),
    ).toBeVisible({ timeout: 30_000 });
    await expect(cancelSection.getByRole("link", { name: "Yêu cầu hủy vé" })).toHaveCount(0);

    // 2. Direct navigation to /cancel renders CancellationBlocked with no submit button.
    await page.goto(`/vi/my-tickets/${ticketId}/cancel`);
    await expect(page.getByRole("heading", { name: "Không gửi được yêu cầu hủy vé" })).toBeVisible({
      timeout: 30_000,
    });
    await expect(
      page.getByText("Sự kiện áp dụng chính sách không hoàn tiền, nên vé đã mua không hủy được."),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Vé trong đơn" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Yêu cầu hủy vé" })).toHaveCount(0);

    // 3. Direct POST /cancellations is rejected with 422 BOOKING_CANCELLATION_REJECTED.
    const env = loadE2eEnv();
    const buyerApi = await createBffContext(baseURL!, BUYER_AUTH);
    try {
      await ensureFreshBffSession(buyerApi, env.buyerEmail, env.buyerPassword);
      const rejected = await buyerApi.post(`${GATEWAY}/orders/${paid.orderId}/cancellations`, {
        headers: { "Idempotency-Key": `e2e-nonref-${uniqueSuffix()}` },
        data: {},
      });
      expect(rejected.status()).toBe(422);
      const body = (await rejected.json()) as {
        code?: string;
        details?: { blocked_reason?: string }[];
      };
      expect(body.code).toBe("BOOKING_CANCELLATION_REJECTED");
      expect(body.details?.[0]?.blocked_reason).toBe("NON_REFUNDABLE");
    } finally {
      await buyerApi.dispose();
    }
  });

  test("vé không tồn tại: trang /cancel hiển thị trạng thái không tìm thấy vé (TICKET_NOT_FOUND)", async ({
    page,
    expectApiError,
  }) => {
    expectApiError("TICKET_NOT_FOUND", { status: 404 });

    await page.goto("/vi/my-tickets/00000000-0000-0000-0000-000000000000/cancel");
    await expect(page.getByRole("heading", { name: "Không tìm thấy vé", level: 1 })).toBeVisible({
      timeout: 30_000,
    });
    await expect(page.getByRole("link", { name: "Vé của tôi", exact: true })).toBeVisible();
  });
});
