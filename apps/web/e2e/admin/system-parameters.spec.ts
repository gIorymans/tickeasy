import path from "node:path";
import type { APIRequestContext } from "@playwright/test";
import { test, expect } from "../fixtures/guard";
import { createBffContext } from "../helpers/auth";

const AUTH_DIR = path.resolve(__dirname, "..", ".auth");
const ADMIN_AUTH = path.join(AUTH_DIR, "admin.json");

const FINANCE_PATH = "/api/dev-gateway/api/v1/admin/system-parameters/finance";

/** Basis points as the screen writes them: 8000 -> "80%", 7950 -> "79,5%". */
function asPercent(bp: number): string {
  return `${new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(bp / 100)}%`;
}

async function getFinanceBp(api: APIRequestContext): Promise<number> {
  const res = await api.get(FINANCE_PATH);
  expect(res.status(), await res.text()).toBe(200);
  const json = (await res.json()) as { data?: { values?: { buyerCancellationMaxRefundRateBp?: number } } };
  const bp = json.data?.values?.buyerCancellationMaxRefundRateBp;
  if (typeof bp !== "number") throw new Error("Missing buyerCancellationMaxRefundRateBp in the finance group response");
  return bp;
}

async function setFinanceBp(api: APIRequestContext, bp: number): Promise<void> {
  const res = await api.put(FINANCE_PATH, { data: { values: { buyerCancellationMaxRefundRateBp: bp } } });
  expect(res.status(), await res.text()).toBe(200);
}

async function getGroupValues(api: APIRequestContext, group: "operations" | "settlement"): Promise<Record<string, number>> {
  const res = await api.get(`/api/dev-gateway/api/v1/admin/system-parameters/${group}`);
  expect(res.status(), await res.text()).toBe(200);
  const json = (await res.json()) as { data?: { values?: Record<string, number> } };
  if (!json.data?.values) throw new Error(`Missing values in the ${group} group response`);
  return json.data.values;
}

/** Numbers as the screen writes them with the vi locale: 5000 -> "5.000". */
function viNumber(value: number): string {
  return new Intl.NumberFormat("vi-VN").format(value);
}

test.describe("B2: Admin tham số hệ thống — 4 nhóm thật, lưu theo nhóm và lịch sử", () => {
  test.use({ storageState: ADMIN_AUTH });

  test("đọc 4 nhóm từ Identity/Catalog/Analytics, lưu nhóm Tài chính sinh lịch sử rồi hoàn nguyên", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const adminApi = await createBffContext(baseURL!, ADMIN_AUTH);
    const originalBp = await getFinanceBp(adminApi);
    const nextBp = originalBp >= 100 ? originalBp - 100 : originalBp + 100;
    const operations = await getGroupValues(adminApi, "operations");
    const settlement = await getGroupValues(adminApi, "settlement");

    try {
      const reviewLoaded = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname.endsWith("/admin/system-parameters/review") &&
          res.status() === 200,
      );
      const historyLoaded = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname.endsWith("/admin/system-parameters/settlement/history") &&
          res.status() === 200,
      );

      await page.goto("/admin/system-parameters", { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: "Tham số hệ thống" })).toBeVisible({ timeout: 30_000 });
      expect((await reviewLoaded).status()).toBe(200);
      expect((await historyLoaded).status()).toBe(200);

      // The four groups the services own, composed by the screen itself (C6).
      await expect(page.getByRole("region", { name: "Duyệt hồ sơ và nhân sự" })).toBeVisible();
      const financeCard = page.getByRole("region", { name: "Tài chính" });
      const operationsCard = page.getByRole("region", { name: "Vận hành" });
      const settlementCard = page.getByRole("region", { name: "Quyết toán" });
      await expect(financeCard).toBeVisible();
      await expect(operationsCard).toBeVisible();
      await expect(settlementCard).toBeVisible();

      // Values come from the real groups, not from fixtures.
      await expect(financeCard.getByText(asPercent(originalBp), { exact: true })).toBeVisible();
      await expect(
        operationsCard.getByText(`${viNumber(operations.reservationTtlSeconds)} giây`, { exact: true }),
      ).toBeVisible();
      await expect(
        settlementCard.getByText(`D+${viNumber(settlement.payoutDeadlineBusinessDays)}`, { exact: true }),
      ).toBeVisible();

      // Saves the cap in basis points: 79% typed -> 7900 stored.
      await financeCard.getByRole("button", { name: "Chỉnh sửa nhóm Tài chính" }).click();
      const capInput = financeCard.getByRole("textbox", { name: "Tỷ lệ hoàn tối đa" });
      await expect(capInput).toHaveValue(String(originalBp / 100).replace(".", ","));
      await capInput.fill(String(nextBp / 100).replace(".", ","));

      const saveRes = page.waitForResponse(
        (res) => res.request().method() === "PUT" && new URL(res.url()).pathname.endsWith("/admin/system-parameters/finance"),
      );
      const historyAfterSave = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname.endsWith("/admin/system-parameters/finance/history") &&
          res.status() === 200,
      );
      await financeCard.getByRole("button", { name: "Lưu", exact: true }).click();
      expect((await saveRes).status()).toBe(200);

      // b2/b3 history: the newest row is the change just made, read from /history.
      const historyJson = (await (await historyAfterSave).json()) as {
        data?: { content?: { key?: string; previousValue?: number | null; newValue?: number | null }[] };
      };
      const newest = historyJson.data?.content?.[0];
      expect(newest?.key).toBe("buyerCancellationMaxRefundRateBp");
      expect(newest?.previousValue).toBe(originalBp);
      expect(newest?.newValue).toBe(nextBp);

      await expect(page.getByText("Đã lưu nhóm Tài chính.")).toBeVisible();
      await expect(financeCard.getByText(asPercent(nextBp), { exact: true })).toBeVisible();
      await expect(
        page.getByRole("row", { name: new RegExp(`${asPercent(originalBp)} → ${asPercent(nextBp)}`) }).first(),
      ).toBeVisible();
    } finally {
      await setFinanceBp(adminApi, originalBp);
      await adminApi.dispose();
    }
  });

  test("chặn giá trị ngoài khoảng tại chỗ và không gửi PUT", async ({ page, guard }) => {
    test.setTimeout(90_000);
    await page.goto("/admin/system-parameters", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Tham số hệ thống" })).toBeVisible({ timeout: 30_000 });

    const financeCard = page.getByRole("region", { name: "Tài chính" });
    await financeCard.getByRole("button", { name: "Chỉnh sửa nhóm Tài chính" }).click();
    const capInput = financeCard.getByRole("textbox", { name: "Tỷ lệ hoàn tối đa" });
    await capInput.fill("101");
    await capInput.blur();
    await expect(financeCard.getByText("Giá trị phải từ 0% đến 100%.")).toBeVisible();

    await financeCard.getByRole("button", { name: "Lưu", exact: true }).click();
    await expect(financeCard.getByRole("alert")).toHaveText("Còn 1 ô cần sửa trước khi lưu.");
    await page.waitForTimeout(500);
    expect(guard.getApiRecords().filter((record) => record.method === "PUT")).toHaveLength(0);

    await financeCard.getByRole("button", { name: "Hủy", exact: true }).click();
    await expect(capInput).toHaveCount(0);
  });
});

test.describe("B2 — Bảo vệ quyền truy cập", () => {
  test.use({ storageState: path.join(AUTH_DIR, "buyer.json") });

  test("buyer vào /admin/system-parameters bị chặn 403 và không thấy màn tham số", async ({ page, expectApiError }) => {
    expectApiError("IDENTITY_PLATFORM_STAFF_REQUIRED");
    const staffProbe = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/platform-staff/me",
    );
    await page.goto("/admin/system-parameters", { waitUntil: "domcontentloaded" });
    expect((await staffProbe).status()).toBe(403);
    await expect(page.getByRole("heading", { name: "Tham số hệ thống" })).toBeHidden();
  });
});
