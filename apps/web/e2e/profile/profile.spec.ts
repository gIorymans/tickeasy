import path from "node:path";
import { test, expect } from "../fixtures/guard";
import {
  createBffContext,
  loadE2eEnv,
  readOtpFromOutbox,
  submitLoginForm,
} from "../helpers/auth";

const INITIAL_PASSWORD = "E2e#ProfileA3!9a";
const UPDATED_PASSWORD = "E2e#ProfileNewA3!7z";

/** Minimal valid 1x1 PNG buffer (decodable by `createImageBitmap` and Identity image validation). */
const TINY_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const AUTH_DIR = path.resolve(__dirname, "..", ".auth");

function uniqueDisposableEmail(tag: string): string {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return `e2e-a3-${tag}-${suffix}@tickeasy.test`;
}

function resolveOtp(env: Record<string, string>, email: string): string {
  const fixed = env.E2E_OTP_CODE?.trim();
  if (fixed) return fixed;
  if (env.E2E_IDENTITY_DB_URL) {
    return readOtpFromOutbox(env.E2E_IDENTITY_DB_URL, email);
  }
  throw new Error(
    "Cannot read email OTP: neither E2E_OTP_CODE nor E2E_IDENTITY_DB_URL is configured in e2e/.env.e2e.",
  );
}

/**
 * Creates and activates a fresh disposable buyer account via the real Identity BFF so profile,
 * avatar, and password mutations never modify the 5 fixed E2E accounts.
 */
async function createDisposableBuyer(
  baseURL: string,
  env: Record<string, string>,
  email: string,
  password: string,
): Promise<void> {
  const guestApi = await createBffContext(baseURL);
  try {
    const regRes = await guestApi.post("/api/identity/registrations", {
      data: {
        fullName: "E2E A3 Initial",
        displayName: "E2E A3 Initial",
        email,
        password,
        termsAccepted: true,
        termsVersion: "v1.0",
      },
    });
    if (!regRes.ok()) {
      throw new Error(
        `Failed to register disposable account ${email}: HTTP ${regRes.status()} ${await regRes.text()}`,
      );
    }

    const otp = resolveOtp(env, email);
    const confirmRes = await guestApi.post("/api/identity/email-verifications/confirm", {
      data: { email, otp },
    });
    if (!confirmRes.ok()) {
      throw new Error(
        `Failed to confirm OTP for disposable account ${email}: HTTP ${confirmRes.status()} ${await confirmRes.text()}`,
      );
    }
  } finally {
    await guestApi.dispose();
  }
}

test.describe("A3 — Buyer Profile, Avatar & Password (deletion deferred under D-02 / BE-DEBT-01)", () => {
  const env = loadE2eEnv();

  test("buyer updates profile, phone, avatar (upload & remove), and password end-to-end", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    if (!baseURL) throw new Error("baseURL is required");

    const email = uniqueDisposableEmail("profile");
    const updatedDisplayName = `e2e-a3-display-${Date.now()}`;
    const updatedFullName = "E2E A3 Updated Full Name";
    const updatedPhone = "0901234567";

    await createDisposableBuyer(baseURL, env, email, INITIAL_PASSWORD);

    // Sign in and land on /profile.
    const meProbe = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/accounts/me",
    );
    await page.goto("/login?returnUrl=%2Fprofile", { waitUntil: "domcontentloaded" });
    await meProbe;

    const loginRes = await submitLoginForm(page, email, INITIAL_PASSWORD);
    expect(loginRes.status()).toBe(200);
    await page.waitForURL(/\/profile(?:\?|$)/);

    await expect(page.getByRole("heading", { name: "Hồ sơ và bảo mật" })).toBeVisible();
    await expect(page.getByText(/Bản xem trước dùng dữ liệu mô phỏng/)).toHaveCount(0);

    // 1. Update displayName & fullName (PATCH /api/identity/accounts/me).
    await page.getByLabel("Tên hiển thị (không bắt buộc)").fill(updatedDisplayName);
    await page.getByLabel("Họ và tên (không bắt buộc)").fill(updatedFullName);

    const patchProfilePromise = page.waitForResponse(
      (res) =>
        res.request().method() === "PATCH" &&
        new URL(res.url()).pathname === "/api/identity/accounts/me",
    );
    await page.getByRole("button", { name: "Lưu thay đổi" }).click();
    const patchProfileRes = await patchProfilePromise;
    expect(patchProfileRes.status()).toBe(200);
    await expect(page.getByText("Đã lưu hồ sơ.")).toBeVisible();

    // 2. Add phone number (PATCH /api/identity/accounts/me).
    await page.getByRole("button", { name: "Thêm số điện thoại" }).click();
    await page.getByLabel("Số điện thoại").fill(updatedPhone);

    const patchPhonePromise = page.waitForResponse(
      (res) =>
        res.request().method() === "PATCH" &&
        new URL(res.url()).pathname === "/api/identity/accounts/me",
    );
    await page.getByRole("button", { name: "Lưu số điện thoại" }).click();
    const patchPhoneRes = await patchPhonePromise;
    expect(patchPhoneRes.status()).toBe(200);
    await expect(page.getByText(updatedPhone)).toBeVisible();

    // 3. Upload avatar (PUT /api/identity/accounts/me/avatar) and then remove it (DELETE).
    const putAvatarPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "PUT" &&
        new URL(res.url()).pathname === "/api/identity/accounts/me/avatar",
    );
    await page.locator('input[type="file"][name="avatar"]').setInputFiles({
      name: "e2e-avatar.png",
      mimeType: "image/png",
      buffer: TINY_PNG_BUFFER,
    });
    const putAvatarRes = await putAvatarPromise;
    expect(putAvatarRes.status()).toBe(200);
    await expect(page.getByText("Đã cập nhật ảnh đại diện.")).toBeVisible();

    const removeAvatarBtn = page.getByRole("button", { name: "Xóa ảnh" });
    await expect(removeAvatarBtn).toBeVisible();
    const deleteAvatarPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "DELETE" &&
        new URL(res.url()).pathname === "/api/identity/accounts/me/avatar",
    );
    await removeAvatarBtn.click();
    const deleteAvatarRes = await deleteAvatarPromise;
    expect(deleteAvatarRes.status()).toBe(200);
    await expect(page.getByText("Đã xóa ảnh đại diện.")).toBeVisible();

    // 4. Reload /profile and verify persisted profile data from Identity.
    const reloadMePromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/accounts/me",
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    const reloadMeRes = await reloadMePromise;
    expect(reloadMeRes.status()).toBe(200);
    await expect(page.getByLabel("Tên hiển thị (không bắt buộc)")).toHaveValue(updatedDisplayName);
    await expect(page.getByLabel("Họ và tên (không bắt buộc)")).toHaveValue(updatedFullName);
    await expect(page.getByText(updatedPhone)).toBeVisible();

    // 5. Change password (PUT /api/identity/accounts/me/password) and verify new password works via BFF.
    await page.getByRole("button", { name: "Đổi mật khẩu" }).click();
    await page.getByLabel("Mật khẩu hiện tại", { exact: true }).fill(INITIAL_PASSWORD);
    await page.getByLabel("Mật khẩu mới", { exact: true }).fill(UPDATED_PASSWORD);
    await page.getByLabel("Nhập lại mật khẩu mới", { exact: true }).fill(UPDATED_PASSWORD);

    const putPasswordPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "PUT" &&
        new URL(res.url()).pathname === "/api/identity/accounts/me/password",
    );
    await page.getByRole("button", { name: "Đổi mật khẩu", exact: true }).click();
    const putPasswordRes = await putPasswordPromise;
    expect(putPasswordRes.status()).toBe(200);
    await expect(
      page.getByText("Đã đổi mật khẩu. Các phiên đăng nhập trên thiết bị khác đã bị đăng xuất."),
    ).toBeVisible();

    // Verify new password can establish a fresh session.
    const verifyApi = await createBffContext(baseURL);
    try {
      const signInRes = await verifyApi.post("/api/identity/sessions", {
        data: { email, password: UPDATED_PASSWORD },
      });
      expect(signInRes.status()).toBe(200);
    } finally {
      await verifyApi.dispose();
    }
  });

  test.describe("wrong current password error", () => {
    test.use({ storageState: path.join(AUTH_DIR, "buyer.json") });

    test("submitting wrong current password returns ACCOUNT_CURRENT_PASSWORD_INCORRECT", async ({
      page,
      expectApiError,
    }) => {
      expectApiError("ACCOUNT_CURRENT_PASSWORD_INCORRECT");

      const mePromise = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/accounts/me",
      );
      await page.goto("/profile", { waitUntil: "domcontentloaded" });
      const meRes = await mePromise;
      expect(meRes.status()).toBe(200);

      await expect(page.getByRole("heading", { name: "Hồ sơ và bảo mật" })).toBeVisible();
      await page.getByRole("button", { name: "Đổi mật khẩu" }).click();
      await page.getByLabel("Mật khẩu hiện tại", { exact: true }).fill("WrongPass123!");
      await page.getByLabel("Mật khẩu mới", { exact: true }).fill("NewValidPass123!");
      await page.getByLabel("Nhập lại mật khẩu mới", { exact: true }).fill("NewValidPass123!");

      const putPasswordPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "PUT" &&
          new URL(res.url()).pathname === "/api/identity/accounts/me/password",
      );
      await page.getByRole("button", { name: "Đổi mật khẩu", exact: true }).click();
      const putPasswordRes = await putPasswordPromise;
      expect(putPasswordRes.status()).toBe(400);
      const body = (await putPasswordRes.json()) as { code?: string };
      expect(body.code).toBe("ACCOUNT_CURRENT_PASSWORD_INCORRECT");

      await expect(page.getByText("Mật khẩu hiện tại chưa đúng. Nhập lại.")).toBeVisible();
    });
  });

  test("buyer checks deletion eligibility (200) and deletes disposable account end-to-end", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    if (!baseURL) throw new Error("baseURL is required");

    const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const email = `e2e-a1-delete-${suffix}@tickeasy.test`;

    await createDisposableBuyer(baseURL, env, email, INITIAL_PASSWORD);

    const meProbe = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/accounts/me",
    );
    await page.goto("/login?returnUrl=%2Fprofile", { waitUntil: "domcontentloaded" });
    await meProbe;

    const loginRes = await submitLoginForm(page, email, INITIAL_PASSWORD);
    expect(loginRes.status()).toBe(200);
    await page.waitForURL(/\/profile(?:\?|$)/);

    const eligibilityPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/accounts/me/deletion-eligibility",
    );
    await page.getByRole("button", { name: "Kiểm tra điều kiện xóa" }).click();
    const eligibilityRes = await eligibilityPromise;
    expect(eligibilityRes.status()).toBe(200);
    const eligibilityBody = (await eligibilityRes.json()) as {
      data?: {
        eligible?: boolean;
        reasons?: Array<{ code: string; message: string }>;
      };
    };
    expect(eligibilityBody.data?.eligible).toBe(true);
    expect(eligibilityBody.data?.reasons).toEqual([]);

    await expect(page.getByText(/Tài khoản không còn ràng buộc\./)).toBeVisible();

    const deletePromise = page.waitForResponse(
      (res) =>
        res.request().method() === "DELETE" &&
        new URL(res.url()).pathname === "/api/identity/accounts/me",
    );
    await page.getByRole("button", { name: "Xóa tài khoản" }).click();
    const deleteRes = await deletePromise;
    expect(deleteRes.status()).toBe(200);
    const deleteBody = (await deleteRes.json()) as { data?: { deleted?: boolean } };
    expect(deleteBody.data?.deleted).toBe(true);

    await expect(page.getByText("Tài khoản đã được xóa")).toBeVisible();
  });
});
