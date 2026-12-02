import { type Page } from "@playwright/test";
import { test, expect } from "../fixtures/guard";
import {
  createBffContext,
  loadE2eEnv,
  readOtpFromOutbox,
  submitLoginForm,
} from "../helpers/auth";

const TEST_PASSWORD = "E2e#AuthFlowA2!9a";
const RESET_NEW_PASSWORD = "E2e#ResetFlowA2!7z";

function uniqueDisposableEmail(tag: string): string {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return `e2e-a2-${tag}-${suffix}@tickeasy.test`;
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
 * Navigates to an auth page and waits for the client-side `/api/identity/accounts/me` probe so
 * React hydration is guaranteed complete before interacting with forms or buttons.
 */
async function gotoAuthPage(page: Page, path: string): Promise<void> {
  const meProbe = page.waitForResponse(
    (res) =>
      res.request().method() === "GET" &&
      new URL(res.url()).pathname === "/api/identity/accounts/me",
  );
  await page.goto(path, { waitUntil: "domcontentloaded" });
  await meProbe;
}

/**
 * Fills the 6-digit OTP into `EmailOtpField`.
 * Clearing box 1 first (`clearFrom(0)`) resets any previous digits cleanly before filling all 6.
 */
async function fillOtpCode(page: Page, code: string): Promise<void> {
  const firstBox = page.getByLabel("Số thứ 1 trên 6");
  await expect(firstBox).toBeEditable();
  await firstBox.fill("");
  await firstBox.fill(code);
}

/**
 * Fills the registration form on `/register` using accessible selectors.
 */
async function fillRegisterForm(
  page: Page,
  fields: { fullName: string; email: string; password: string; acceptTerms?: boolean },
): Promise<void> {
  await page.getByLabel("Họ và tên").fill(fields.fullName);
  await page.getByLabel("Email", { exact: true }).fill(fields.email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(fields.password);
  await page.getByLabel("Nhập lại mật khẩu", { exact: true }).fill(fields.password);

  if (fields.acceptTerms !== false) {
    const checkbox = page.getByRole("checkbox");
    if (!(await checkbox.isChecked())) {
      await page.getByText("Tôi đồng ý với").click();
      await expect(checkbox).toBeChecked();
    }
  }
}

/**
 * Creates and activates a fresh disposable account through the real Identity BFF so password reset
 * tests never mutate the 5 fixed E2E accounts.
 */
async function createDisposableActiveAccount(
  baseURL: string,
  env: Record<string, string>,
  email: string,
  password: string,
): Promise<void> {
  const guestApi = await createBffContext(baseURL);
  try {
    const regRes = await guestApi.post("/api/identity/registrations", {
      data: {
        fullName: "E2E A2 Disposable",
        displayName: "E2E A2 Disposable",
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

test.describe("A2 — Registration, Email OTP, Forgot/Reset Password & Google OAuth redirect", () => {
  const env = loadE2eEnv();

  test("duplicate email registration returns AUTH_EMAIL_ALREADY_EXISTS and shows sign-in link", async ({
    page,
    expectApiError,
  }) => {
    expectApiError("AUTH_EMAIL_ALREADY_EXISTS", {
      status: 409,
      pathPattern: /^\/api\/identity\/registrations$/,
    });

    await gotoAuthPage(page, "/register");
    await expect(page.getByRole("heading", { name: "Đăng ký" })).toBeVisible();

    await fillRegisterForm(page, {
      fullName: "E2E Duplicate Buyer",
      email: env.E2E_BUYER_EMAIL,
      password: TEST_PASSWORD,
    });

    const regPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === "/api/identity/registrations",
    );
    await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
    const regRes = await regPromise;
    expect(regRes.status()).toBe(409);

    const mainAlert = page.locator("main").getByRole("alert").first();
    await expect(mainAlert).toContainText(`Email ${env.E2E_BUYER_EMAIL} đã có tài khoản Tickeasy.`);
    await expect(page.getByRole("link", { name: "Đăng nhập bằng email này" })).toHaveAttribute(
      "href",
      "/login",
    );
    await expect(
      page.getByText("Dùng email khác để đăng ký, hoặc đăng nhập bằng email này."),
    ).toBeVisible();
  });

  test("register with email, reject wrong OTP (AUTH_OTP_INVALID_OR_EXPIRED), then activate with real OTP", async ({
    page,
    context,
    expectApiError,
  }) => {
    const email = uniqueDisposableEmail("reg");

    expectApiError("AUTH_OTP_INVALID_OR_EXPIRED", {
      status: 400,
      pathPattern: /^\/api\/identity\/email-verifications\/confirm$/,
    });

    // Use returnUrl=/profile so post-activation navigation stays within Identity-only routes.
    await gotoAuthPage(page, "/register?returnUrl=%2Fprofile");
    await fillRegisterForm(page, {
      fullName: "E2E A2 New Buyer",
      email,
      password: TEST_PASSWORD,
    });

    const regPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === "/api/identity/registrations",
    );
    await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
    const regRes = await regPromise;
    expect(regRes.status()).toBe(201);

    await expect(page.getByRole("heading", { name: "Xác thực email" })).toBeVisible();
    await expect(page.getByText(email)).toBeVisible();

    // 1. Wrong OTP -> 400 AUTH_OTP_INVALID_OR_EXPIRED
    const realOtp = resolveOtp(env, email);
    const wrongOtp = realOtp === "999999" ? "888888" : "999999";

    const wrongConfirmPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === "/api/identity/email-verifications/confirm",
    );
    await fillOtpCode(page, wrongOtp);
    const wrongConfirmRes = await wrongConfirmPromise;
    expect(wrongConfirmRes.status()).toBe(400);

    await expect(
      page.getByText("Mã xác thực không đúng. Kiểm tra email rồi nhập lại."),
    ).toBeVisible();

    // 2. Real OTP -> 200, HttpOnly cookies set, redirected to /profile signed in
    const validConfirmPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === "/api/identity/email-verifications/confirm",
    );
    await fillOtpCode(page, realOtp);
    const validConfirmRes = await validConfirmPromise;
    expect(validConfirmRes.status()).toBe(200);

    await expect(page).toHaveURL(/\/profile(?:\?|$)/, { timeout: 15_000 });
    await expect(page.getByRole("button", { name: /Tài khoản của/ })).toBeVisible();

    const cookies = await context.cookies();
    expect(cookies.find((c) => c.name === "tickeasy_session")?.value).toBeTruthy();
    expect(cookies.find((c) => c.name === "tickeasy_refresh")?.value).toBeTruthy();
  });

  test("5 wrong registration OTP attempts trigger AUTH_OTP_MAX_ATTEMPTS and lock the OTP input", async ({
    page,
    expectApiError,
  }) => {
    const email = uniqueDisposableEmail("maxotp");

    expectApiError("AUTH_OTP_INVALID_OR_EXPIRED", {
      status: 400,
      pathPattern: /^\/api\/identity\/email-verifications\/confirm$/,
    });
    expectApiError("AUTH_OTP_MAX_ATTEMPTS", {
      pathPattern: /^\/api\/identity\/email-verifications\/confirm$/,
    });

    await gotoAuthPage(page, "/register");
    await fillRegisterForm(page, {
      fullName: "E2E A2 Max OTP",
      email,
      password: TEST_PASSWORD,
    });

    const regPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === "/api/identity/registrations",
    );
    await page.getByRole("button", { name: "Đăng ký", exact: true }).click();
    expect((await regPromise).status()).toBe(201);
    await expect(page.getByRole("heading", { name: "Xác thực email" })).toBeVisible();

    const realOtp = resolveOtp(env, email);
    const wrongOtp = realOtp === "999999" ? "888888" : "999999";

    let lastBody: { code?: string } | null = null;
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const confirmPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === "/api/identity/email-verifications/confirm",
      );
      await fillOtpCode(page, wrongOtp);
      const res = await confirmPromise;
      lastBody = (await res.json()) as { code?: string };
      if (attempt < 5) {
        expect(lastBody.code).toBe("AUTH_OTP_INVALID_OR_EXPIRED");
      }
    }

    expect(lastBody?.code).toBe("AUTH_OTP_MAX_ATTEMPTS");
    await expect(
      page.getByText("Bạn đã nhập sai mã quá số lần cho phép. Gửi lại mã để nhận mã mới."),
    ).toBeVisible();
    await expect(page.getByLabel("Số thứ 1 trên 6")).toBeDisabled();
    await expect(page.getByRole("button", { name: "Xác thực", exact: true })).toBeDisabled();
  });

  test("forgot password rejects wrong OTP, succeeds with real OTP, and allows sign-in with new password", async ({
    page,
    baseURL,
    expectApiError,
  }) => {
    const email = uniqueDisposableEmail("reset");
    await createDisposableActiveAccount(
      baseURL ?? "http://localhost:3000",
      env,
      email,
      TEST_PASSWORD,
    );

    expectApiError("AUTH_OTP_INVALID_OR_EXPIRED", {
      status: 400,
      pathPattern: /^\/api\/identity\/password-resets\/confirm$/,
    });

    // Keep returnUrl=/profile so post-login redirect stays within Identity-only routes.
    await gotoAuthPage(page, "/forgot-password?returnUrl=%2Fprofile");
    await expect(page.getByRole("heading", { name: "Quên mật khẩu" })).toBeVisible();

    await page.getByLabel("Email", { exact: true }).fill(email);
    const reqResetPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === "/api/identity/password-resets",
    );
    await page.getByRole("button", { name: "Gửi mã xác thực" }).click();
    expect((await reqResetPromise).status()).toBe(200);

    await expect(page.getByRole("heading", { name: "Đặt lại mật khẩu" })).toBeVisible();

    // 1. Wrong OTP -> 400 AUTH_OTP_INVALID_OR_EXPIRED
    const realOtp = resolveOtp(env, email);
    const wrongOtp = realOtp === "999999" ? "888888" : "999999";

    await fillOtpCode(page, wrongOtp);
    await page.getByLabel("Mật khẩu mới", { exact: true }).fill(RESET_NEW_PASSWORD);
    await page.getByLabel("Nhập lại mật khẩu mới", { exact: true }).fill(RESET_NEW_PASSWORD);

    const wrongConfirmPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === "/api/identity/password-resets/confirm",
    );
    await page.getByRole("button", { name: "Đặt lại mật khẩu", exact: true }).click();
    expect((await wrongConfirmPromise).status()).toBe(400);

    await expect(
      page.getByText("Mã xác thực không đúng. Kiểm tra email rồi nhập lại."),
    ).toBeVisible();

    // 2. Real OTP -> 200 -> done confirmation screen
    await fillOtpCode(page, realOtp);
    const validConfirmPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === "/api/identity/password-resets/confirm",
    );
    await page.getByRole("button", { name: "Đặt lại mật khẩu", exact: true }).click();
    expect((await validConfirmPromise).status()).toBe(200);

    await expect(page.getByRole("heading", { name: "Đã đặt lại mật khẩu" })).toBeVisible();
    await expect(
      page.getByText(
        "Tài khoản đã được đăng xuất khỏi mọi thiết bị và trình duyệt khác. Ở những nơi đó, đăng nhập lại bằng mật khẩu mới.",
      ),
    ).toBeVisible();

    // 3. Sign in with the new password -> redirected to /profile
    await page.locator("main").getByRole("link", { name: "Đăng nhập" }).click();
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fprofile/);
    const loginRes = await submitLoginForm(page, email, RESET_NEW_PASSWORD);
    expect(loginRes.status()).toBe(200);
    await expect(page).toHaveURL(/\/profile(?:\?|$)/, { timeout: 15_000 });
    await expect(page.getByRole("button", { name: /Tài khoản của/ })).toBeVisible();
  });

  test("Google OAuth buttons on /login and /register redirect to Google authorization URL via real BFF", async ({
    page,
  }) => {
    let capturedRedirect: { status: number; location: string | null; requestUrl: string } | null =
      null;

    // Intercept the BFF start route after fetching its real 307 response (without following to
    // accounts.google.com, which would trip the external-origin guard).
    await page.route("**/api/identity/oauth/google/start*", async (route) => {
      const response = await route.fetch({ maxRedirects: 0 });
      capturedRedirect = {
        status: response.status(),
        location: response.headers()["location"] ?? null,
        requestUrl: route.request().url(),
      };
      await route.fulfill({ status: 204, body: "" });
    });

    // 1. /login -> "Đăng nhập bằng Google"
    await gotoAuthPage(page, "/login");
    await page.getByRole("button", { name: "Đăng nhập bằng Google" }).click();
    await expect.poll(() => capturedRedirect).not.toBeNull();

    expect(capturedRedirect!.status).toBe(307);
    expect(capturedRedirect!.location).toMatch(
      /^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/,
    );
    const loginOAuthUrl = new URL(capturedRedirect!.location!);
    expect(loginOAuthUrl.searchParams.get("client_id")).toBeTruthy();
    expect(loginOAuthUrl.searchParams.get("response_type")).toBe("code");
    expect(loginOAuthUrl.searchParams.get("state")).toBeTruthy();

    // 2. /register -> requires terms first, then redirects with accepted_terms=true
    capturedRedirect = null;
    await gotoAuthPage(page, "/register");
    await page.getByRole("button", { name: "Đăng ký bằng Google" }).click();
    await expect(
      page.getByText("Đồng ý với Điều khoản sử dụng và Chính sách dữ liệu cá nhân để đăng ký."),
    ).toBeVisible();
    expect(capturedRedirect).toBeNull();

    await page.getByText("Tôi đồng ý với").click();
    await expect(page.getByRole("checkbox")).toBeChecked();
    await page.getByRole("button", { name: "Đăng ký bằng Google" }).click();
    await expect.poll(() => capturedRedirect).not.toBeNull();

    expect(capturedRedirect!.status).toBe(307);
    expect(new URL(capturedRedirect!.requestUrl).searchParams.get("accepted_terms")).toBe("true");
    expect(capturedRedirect!.location).toMatch(
      /^https:\/\/accounts\.google\.com\/o\/oauth2\/v2\/auth\?/,
    );
  });
});
