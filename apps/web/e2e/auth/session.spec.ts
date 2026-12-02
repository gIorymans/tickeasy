import { test, expect } from "../fixtures/guard";
import { getAuthStatePath } from "../global-setup";
import {
  createBffContext,
  loadE2eEnv,
  readOtpFromOutbox,
  submitLoginForm,
} from "../helpers/auth";

const LOCKED_TEST_EMAIL = "e2e-a1-locked@tickeasy.test";
const LOCKED_TEST_PASSWORD = "E2e#LockedA1Test!9a";

/**
 * Idempotently ensures the disposable `e2e-a1-locked@tickeasy.test` account exists and is LOCKED
 * by platform admin, without touching any of the 5 fixed E2E accounts.
 */
async function ensureLockedTestAccount(baseURL: string, env: Record<string, string>): Promise<void> {
  const guestApi = await createBffContext(baseURL);
  const adminApi = await createBffContext(baseURL, getAuthStatePath("admin"));

  try {
    const probe = await guestApi.post("/api/identity/sessions", {
      data: { email: LOCKED_TEST_EMAIL, password: LOCKED_TEST_PASSWORD },
    });
    const probeBody = (await probe.json().catch(() => null)) as {
      code?: string;
      data?: { account?: { id?: string } };
    } | null;

    if (probe.status() === 403 && probeBody?.code === "AUTH_ACCOUNT_LOCKED") {
      return;
    }

    let accountId = probe.ok() ? probeBody?.data?.account?.id : undefined;

    if (!accountId) {
      const regRes = await guestApi.post("/api/identity/registrations", {
        data: {
          fullName: "E2E A1 Locked",
          displayName: "E2E A1 Locked",
          email: LOCKED_TEST_EMAIL,
          password: LOCKED_TEST_PASSWORD,
          termsAccepted: true,
          termsVersion: "v1.0",
        },
      });
      if (!regRes.ok() && regRes.status() !== 409) {
        throw new Error(
          `Failed to register disposable locked account: HTTP ${regRes.status()} ${await regRes.text()}`,
        );
      }

      const otp =
        env.E2E_OTP_CODE?.trim() ||
        (env.E2E_IDENTITY_DB_URL
          ? readOtpFromOutbox(env.E2E_IDENTITY_DB_URL, LOCKED_TEST_EMAIL)
          : "");
      if (!otp) {
        throw new Error(
          "Cannot verify disposable locked account: neither E2E_OTP_CODE nor E2E_IDENTITY_DB_URL is set.",
        );
      }

      const confirmRes = await guestApi.post("/api/identity/email-verifications/confirm", {
        data: { email: LOCKED_TEST_EMAIL, otp },
      });
      if (!confirmRes.ok()) {
        throw new Error(
          `Failed to confirm OTP for disposable locked account: HTTP ${confirmRes.status()} ${await confirmRes.text()}`,
        );
      }
      const confirmBody = (await confirmRes.json()) as { data?: { account?: { id?: string } } };
      accountId = confirmBody.data?.account?.id;
    }

    if (!accountId) {
      throw new Error("Could not resolve accountId for disposable locked account.");
    }

    const lockRes = await adminApi.post(`/api/identity/admin/accounts/${accountId}/lock`, {
      data: { reason: "e2e-a1-locked-account-verification" },
    });
    if (!lockRes.ok()) {
      throw new Error(
        `Admin failed to lock disposable account ${accountId}: HTTP ${lockRes.status()} ${await lockRes.text()}`,
      );
    }
  } finally {
    await guestApi.dispose();
    await adminApi.dispose();
  }
}

test.describe("A1 — Identity session, login, logout, refresh, route guard & no CAPTCHA", () => {
  const env = loadE2eEnv();

  test("route guard redirects unauthenticated visitors on /profile, /org, /admin to /login with returnUrl and no CAPTCHA", async ({
    page,
    allowZeroApiCalls,
  }) => {
    allowZeroApiCalls("Proxy route guard redirects before protected API calls; /login itself probes no auth.");

    for (const protectedPath of ["/profile", "/org/events", "/admin"]) {
      await page.goto(protectedPath, { waitUntil: "domcontentloaded" });
      await expect(page).toHaveURL(
        new RegExp(`/login\\?returnUrl=${encodeURIComponent(protectedPath)}`),
      );
      await expect(page.getByRole("heading", { name: "Đăng nhập" })).toBeVisible();
      await expect(page.locator('input[name="captcha"]')).toHaveCount(0);
      await expect(page.getByText(/CAPTCHA/i)).toHaveCount(0);
    }
  });

  test("wrong password returns AUTH_INVALID_CREDENTIALS and shows error without CAPTCHA", async ({
    page,
    expectApiError,
  }) => {
    expectApiError("AUTH_INVALID_CREDENTIALS", {
      status: 401,
      pathPattern: /^\/api\/identity\/sessions$/,
    });

    await page.goto("/login", { waitUntil: "domcontentloaded" });
    const loginRes = await submitLoginForm(page, env.E2E_BUYER_EMAIL, "WrongPassword#999!");
    expect(loginRes.status()).toBe(401);

    await expect(page.locator("main").getByRole("alert")).toContainText(
      "Email hoặc mật khẩu không đúng. Kiểm tra lại rồi đăng nhập.",
    );
    await expect(page.locator('input[name="captcha"]')).toHaveCount(0);
    await expect(page.getByText(/CAPTCHA/i)).toHaveCount(0);
  });

  test("locked account returns AUTH_ACCOUNT_LOCKED and shows locked notice with support contact", async ({
    page,
    baseURL,
    expectApiError,
  }) => {
    await ensureLockedTestAccount(baseURL ?? "http://localhost:3000", env);

    expectApiError("AUTH_ACCOUNT_LOCKED", {
      status: 403,
      pathPattern: /^\/api\/identity\/sessions$/,
    });

    await page.goto("/login", { waitUntil: "domcontentloaded" });
    const loginRes = await submitLoginForm(page, LOCKED_TEST_EMAIL, LOCKED_TEST_PASSWORD);
    expect(loginRes.status()).toBe(403);

    const alert = page.locator("main").getByRole("alert");
    await expect(alert).toContainText("Tài khoản của bạn đã bị khóa.");
  });

  test.describe("buyer forbidden on /admin", () => {
    test.use({ storageState: getAuthStatePath("buyer") });

    test("buyer cannot access /admin and receives 403 forbidden screen", async ({
      page,
      expectApiError,
    }) => {
      expectApiError("IDENTITY_PLATFORM_STAFF_REQUIRED", {
        status: 403,
        pathPattern: /^\/api\/identity\/platform-staff\/me$/,
      });

      const staffPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/platform-staff/me",
      );
      await page.goto("/admin", { waitUntil: "domcontentloaded" });
      const staffRes = await staffPromise;
      expect(staffRes.status()).toBe(403);
      const body = (await staffRes.json()) as { code?: string };
      expect(body.code).toBe("IDENTITY_PLATFORM_STAFF_REQUIRED");

      await expect(
        page.getByRole("heading", { name: "Bạn không có quyền truy cập khu vực này" }),
      ).toBeVisible();
      await expect(page.getByRole("link", { name: "Về trang chủ Tickeasy" })).toBeVisible();
    });
  });

  test("buyer login with returnUrl, silent BFF token refresh rotation, and expired session redirect", async ({
    page,
    context,
    baseURL,
    expectApiError,
  }) => {
    const resolvedBaseUrl = baseURL ?? "http://localhost:3000";

    // 1. Open protected page -> redirected to /login?returnUrl=%2Fprofile
    await page.goto("/profile", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Fprofile/);

    // 2. Sign in as buyer -> redirected back to /profile
    const loginRes = await submitLoginForm(page, env.E2E_BUYER_EMAIL, env.E2E_BUYER_PASSWORD);
    expect(loginRes.status()).toBe(200);

    await expect(page).toHaveURL(/\/profile(?:\?|$)/);
    await expect(page.getByRole("button", { name: /Tài khoản của/ })).toBeVisible();

    // 3. Verify silent BFF refresh rotation when access token is expired/invalid but refresh token is valid
    const cookiesBefore = await context.cookies();
    const refreshBefore = cookiesBefore.find((c) => c.name === "tickeasy_refresh")?.value;
    expect(refreshBefore).toBeTruthy();

    await context.addCookies([
      {
        name: "tickeasy_session",
        value: "expired-access-token-for-e2e-refresh",
        url: resolvedBaseUrl,
        httpOnly: true,
        sameSite: "Lax",
      },
    ]);

    const meAfterRefreshPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/accounts/me",
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    const meAfterRefresh = await meAfterRefreshPromise;
    expect(meAfterRefresh.status()).toBe(200);

    const cookiesAfter = await context.cookies();
    const sessionAfter = cookiesAfter.find((c) => c.name === "tickeasy_session")?.value;
    const refreshAfter = cookiesAfter.find((c) => c.name === "tickeasy_refresh")?.value;
    expect(sessionAfter).toBeTruthy();
    expect(sessionAfter).not.toBe("expired-access-token-for-e2e-refresh");
    expect(refreshAfter).toBeTruthy();
    expect(refreshAfter).not.toBe(refreshBefore);

    // 4. Expired/invalid session & refresh cookies -> AUTH_SESSION_EXPIRED -> redirect to /login?reason=expired
    await page.goto("about:blank");
    await context.clearCookies();

    expectApiError("AUTH_SESSION_EXPIRED", {
      status: 401,
      pathPattern: /^\/api\/identity\/accounts\/me$/,
    });

    await context.addCookies([
      {
        name: "tickeasy_session",
        value: "invalid-expired-access",
        url: resolvedBaseUrl,
        httpOnly: true,
        sameSite: "Lax",
      },
      {
        name: "tickeasy_refresh",
        value: "invalid-expired-refresh",
        domain: new URL(resolvedBaseUrl).hostname,
        path: "/api",
        httpOnly: true,
        sameSite: "Strict",
      },
    ]);

    await page.goto("/profile", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/login\?.*reason=expired/);
    await expect(
      page.getByText("Phiên đăng nhập đã hết hạn. Đăng nhập lại để tiếp tục."),
    ).toBeVisible();
  });

  test("org-manager signs in via UI with returnUrl and opens /org/members", async ({ page }) => {
    await page.goto("/org/members", { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(/\/login\?returnUrl=%2Forg%2Fmembers/);

    const membershipPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/memberships/current",
    );
    const loginRes = await submitLoginForm(
      page,
      env.E2E_ORG_MANAGER_EMAIL,
      env.E2E_ORG_MANAGER_PASSWORD,
    );
    expect(loginRes.status()).toBe(200);

    const membershipRes = await membershipPromise;
    expect(membershipRes.status()).toBe(200);
    await expect(page).toHaveURL(/\/org\/members(?:\?|$)/);
  });

  test("admin signs in via UI, lands on /admin by default, and logs out cleanly", async ({
    page,
    context,
  }) => {
    await page.goto("/login", { waitUntil: "domcontentloaded" });
    const staffPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/platform-staff/me",
    );
    const loginRes = await submitLoginForm(page, env.E2E_ADMIN_EMAIL, env.E2E_ADMIN_PASSWORD);
    expect(loginRes.status()).toBe(200);

    const staffRes = await staffPromise;
    expect(staffRes.status()).toBe(200);
    await expect(page).toHaveURL(/\/admin(?:\/|\?|$)/);

    // Log out from AdminAccountMenu -> DELETE /api/identity/sessions/current 200 -> /login
    await page.getByRole("button", { name: /Tài khoản / }).click();
    const logoutPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "DELETE" &&
        new URL(res.url()).pathname === "/api/identity/sessions/current",
    );
    await page.getByRole("menuitem", { name: "Đăng xuất" }).click();
    const logoutRes = await logoutPromise;
    expect(logoutRes.status()).toBe(200);

    await expect(page).toHaveURL(/\/login(?:\?|$)/);
    const cookiesAfterLogout = await context.cookies();
    expect(cookiesAfterLogout.find((c) => c.name === "tickeasy_session")).toBeUndefined();
    expect(cookiesAfterLogout.find((c) => c.name === "tickeasy_refresh")).toBeUndefined();
  });
});
