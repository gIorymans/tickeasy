import { formatDisplayCode } from "../../src/lib/format/display-code";
import { test, expect } from "../fixtures/guard";
import { createBffContext } from "../helpers/auth";
import {
  ADMIN_AUTH,
  BUYER_AUTH,
  createEventWithPaidOrder,
  createSaleableEvent,
  E2E_MAX_TICKETS_PER_ACCOUNT,
  E2E_RECIPIENT_PHONE,
  ORG_MANAGER_AUTH,
  waitForOnSale,
} from "../helpers/create-paid-order";

/**
 * D2: buyer purchase flow end to end (ticket-reservation-flow 1.1-1.4, FR22-FR26) against the live
 * Booking, Payment and Ticketing services:
 * event discovery -> session -> tickets -> hold -> recipient -> payment -> fake provider -> my
 * tickets. Each run creates its own approved `e2e-*` event through the real Catalog queue.
 */

test.describe("D2: luồng mua vé đầu-cuối", () => {
  test.use({ storageState: BUYER_AUTH });

  test("tìm sự kiện, chọn vé, giữ chỗ, thanh toán fake provider và thấy vé trong Vé của tôi", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(240_000);
    const orgApi = await createBffContext(baseURL!, ORG_MANAGER_AUTH);
    const adminApi = await createBffContext(baseURL!, ADMIN_AUTH);
    const buyerApi = await createBffContext(baseURL!, BUYER_AUTH);
    const event = await createSaleableEvent(orgApi, adminApi, "d2-happy");

    try {
      await waitForOnSale(buyerApi, event.sessionId);

      // 1. Event detail: the approved event is public and on sale.
      await page.goto(`/vi/events/${event.slug}`);
      await expect(page.getByRole("heading", { name: event.eventName, level: 1 })).toBeVisible({
        timeout: 30_000,
      });
      const purchasePanel = page.getByRole("region", { name: "Đặt vé" });
      await expect(purchasePanel.getByText("Từ 250.000 ₫")).toBeVisible();

      await purchasePanel.getByRole("button", { name: "Chọn vé", exact: true }).click();

      // 2. Booking step 1: quantity, gateway-priced subtotal and the hold.
      await page.waitForURL(/\/booking\/[^/]+\/tickets$/, { timeout: 30_000 });
      await expect(page.getByRole("heading", { name: "Hạng vé" })).toBeVisible({ timeout: 30_000 });
      await expect(page.getByText("Tối đa 4 vé cho mỗi tài khoản cho sự kiện này.").first()).toBeVisible();

      const increase = page.getByRole("button", { name: /Thêm 1 vé/ });
      await increase.click();
      await increase.click();
      const summary = page.getByRole("region", { name: "Tóm tắt đơn hàng" });
      await expect(summary.getByText("500.000 ₫").first()).toBeVisible();

      await page.getByRole("button", { name: "Giữ chỗ và tiếp tục" }).first().click();

      // 3. Booking step 2: the hold is active and the recipient is saved by the gateway.
      await page.waitForURL(/\/booking\/[^/]+\/details$/, { timeout: 40_000 });
      await expect(page.getByText("Đang giữ chỗ cho bạn").locator("visible=true").first()).toBeVisible({
        timeout: 30_000,
      });
      const phoneField = page.getByLabel("Số điện thoại");
      await expect(phoneField).toBeVisible({ timeout: 30_000 });
      await phoneField.fill(E2E_RECIPIENT_PHONE);
      await expect(page.getByLabel("Email")).toHaveValue("e2e.buyer@tickeasy.test");

      await page.getByRole("button", { name: "Tiếp tục", exact: true }).first().click();

      // 4. Booking step 3: payment methods from Payment, terms tick, order + transaction.
      await page.waitForURL(/\/booking\/[^/]+\/payment$/, { timeout: 40_000 });
      await expect(page.getByRole("heading", { name: "Phương thức thanh toán" })).toBeVisible({
        timeout: 30_000,
      });
      await page.getByText("E-Wallet", { exact: true }).click();
      // The checkbox label contains links: press on the box itself, not on the link text.
      await page
        .locator('label:has(input[name="acceptedPurchaseTerms"])')
        .click({ position: { x: 8, y: 8 } });
      await expect(page.locator('input[name="acceptedPurchaseTerms"]')).toBeChecked();

      await page.getByRole("button", { name: "Thanh toán bằng E-Wallet" }).first().click();

      // 5. The dev fake provider plays the gateway callback.
      await page.waitForURL(/\/dev\/fake-provider\/pay\//, { timeout: 60_000 });
      const transactionId = page.url().match(/\/pay\/([^?/]+)/)?.[1] ?? "";
      expect(transactionId).not.toBe("");
      await page.getByRole("button", { name: "Thanh toán thành công" }).click();

      // 6. Payment result polls the order until it is paid.
      await page.waitForURL(/\/orders\/[^/]+\/payment-result$/, { timeout: 60_000 });
      const orderId = page.url().match(/\/orders\/([^/]+)\/payment-result/)?.[1] ?? "";
      expect(orderId).not.toBe("");
      await expect(page.getByRole("heading", { name: "Thanh toán thành công" })).toBeVisible({
        timeout: 60_000,
      });
      await expect(page.getByText(formatDisplayCode("order", orderId))).toBeVisible();
      await expect(page.getByText("Email nhận vé", { exact: true })).toBeVisible();

      // 7. "Vé của tôi": Ticketing issued one ticket per bought seat.
      await page.getByRole("link", { name: "Xem vé của tôi" }).click();
      await page.waitForURL(/\/my-tickets$/, { timeout: 30_000 });
      await expect(page.getByRole("heading", { name: event.eventName })).toHaveCount(2, {
        timeout: 30_000,
      });
      await expect(page.getByText("Mã vé").first()).toBeVisible();
    } finally {
      await orgApi.dispose();
      await adminApi.dispose();
      await buyerApi.dispose();
    }
  });

  test("thanh toán thất bại nhả vé để đặt lại, và BE chặn vượt hạn mức vé", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(240_000);
    const orgApi = await createBffContext(baseURL!, ORG_MANAGER_AUTH);
    const adminApi = await createBffContext(baseURL!, ADMIN_AUTH);
    const buyerApi = await createBffContext(baseURL!, BUYER_AUTH);
    const event = await createSaleableEvent(orgApi, adminApi, "d2-failure");

    try {
      // Booking business rule: the account limit refuses a hold before any UI.
      await waitForOnSale(buyerApi, event.sessionId);
      const overLimit = await buyerApi.post(
        `/api/dev-gateway/api/v1/reservations`,
        {
          data: {
            sessionId: event.sessionId,
            seatIds: [],
            gaItems: [{ ticketTypeId: event.ticketTypeId, quantity: E2E_MAX_TICKETS_PER_ACCOUNT + 1 }],
          },
        },
      );
      expect(overLimit.status()).toBe(400);
      const overLimitBody = (await overLimit.json()) as { code?: string };
      expect(overLimitBody.code).toBe("BOOKING_MAX_PER_ORDER_EXCEEDED");

      // A normal purchase, then a refused payment at the fake provider.
      await page.goto(`/vi/events/${event.slug}`);
      await expect(page.getByRole("heading", { name: event.eventName, level: 1 })).toBeVisible({
        timeout: 30_000,
      });
      await page.getByRole("region", { name: "Đặt vé" }).getByRole("button", { name: "Chọn vé", exact: true }).click();

      await page.waitForURL(/\/booking\/[^/]+\/tickets$/, { timeout: 30_000 });
      await page.getByRole("button", { name: /Thêm 1 vé/ }).click();
      await page.getByRole("button", { name: "Giữ chỗ và tiếp tục" }).first().click();

      await page.waitForURL(/\/booking\/[^/]+\/details$/, { timeout: 40_000 });
      const phoneField = page.getByLabel("Số điện thoại");
      await expect(phoneField).toBeVisible({ timeout: 30_000 });
      await phoneField.fill(E2E_RECIPIENT_PHONE);
      await page.getByRole("button", { name: "Tiếp tục", exact: true }).first().click();

      await page.waitForURL(/\/booking\/[^/]+\/payment$/, { timeout: 40_000 });
      await expect(page.getByRole("heading", { name: "Phương thức thanh toán" })).toBeVisible({
        timeout: 30_000,
      });

      const payWithFakeWallet = async () => {
        await page.getByText("E-Wallet", { exact: true }).click();
        await page
          .locator('label:has(input[name="acceptedPurchaseTerms"])')
          .click({ position: { x: 8, y: 8 } });
        await page.getByRole("button", { name: "Thanh toán bằng E-Wallet" }).first().click();
        await page.waitForURL(/\/dev\/fake-provider\/pay\//, { timeout: 60_000 });
      };

      await payWithFakeWallet();
      await page.getByRole("button", { name: "Thanh toán thất bại (ví không đủ tiền)" }).click();

      await page.waitForURL(/\/orders\/[^/]+\/payment-result$/, { timeout: 60_000 });
      await expect(page.getByRole("heading", { name: "Thanh toán không thành công" })).toBeVisible({
        timeout: 60_000,
      });
      // Failed payment releases the hold: follow "Chọn lại vé" to re-hold and pay successfully.
      await expect(
        page.getByText("Giao dịch không thành công. Bạn chưa bị trừ tiền và vé đã được nhả, vui lòng chọn lại vé."),
      ).toBeVisible();
      const reselectLink = page.getByRole("link", { name: "Chọn lại vé" });
      await expect(reselectLink).toBeVisible();
      await reselectLink.click();
      await page.waitForURL(/\/booking\/[^/]+\/tickets$/, { timeout: 30_000 });

      await page.getByRole("button", { name: /Thêm 1 vé/ }).click();
      await page.getByRole("button", { name: "Giữ chỗ và tiếp tục" }).first().click();

      await page.waitForURL(/\/booking\/[^/]+\/details$/, { timeout: 40_000 });
      const retryPhoneField = page.getByLabel("Số điện thoại");
      await expect(retryPhoneField).toBeVisible({ timeout: 30_000 });
      await retryPhoneField.fill(E2E_RECIPIENT_PHONE);
      await page.getByRole("button", { name: "Tiếp tục", exact: true }).first().click();

      await page.waitForURL(/\/booking\/[^/]+\/payment$/, { timeout: 40_000 });
      await expect(page.getByRole("heading", { name: "Phương thức thanh toán" })).toBeVisible({
        timeout: 30_000,
      });
      await payWithFakeWallet();
      await page.getByRole("button", { name: "Thanh toán thành công" }).click();
      await page.waitForURL(/\/orders\/[^/]+\/payment-result$/, { timeout: 60_000 });
      await expect(page.getByRole("heading", { name: "Thanh toán thành công" })).toBeVisible({
        timeout: 60_000,
      });
    } finally {
      await orgApi.dispose();
      await adminApi.dispose();
      await buyerApi.dispose();
    }
  });

  test("helper createEventWithPaidOrder tạo đơn PAID qua API và hiển thị vé trong Vé của tôi", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(240_000);
    const paid = await createEventWithPaidOrder(baseURL!, "d2-helper", { quantity: 1 });
    expect(paid.orderId).not.toBe("");
    expect(paid.ticketIds).toHaveLength(1);

    await page.goto("/my-tickets");
    await expect(page.getByRole("heading", { name: paid.eventName })).toBeVisible({
      timeout: 30_000,
    });
  });
});
