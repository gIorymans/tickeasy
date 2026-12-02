import path from "node:path";
import { type Page } from "@playwright/test";
import { test, expect } from "../fixtures/guard";
import {
  createBffContext,
  loadE2eEnv,
  readOtpFromOutbox,
  submitLoginForm,
} from "../helpers/auth";

const TEST_PASSWORD = "E2e#OrgAppA4!9a";
/** Tax code reserved by the seeded active organization (`E2E Tickeasy Org` in seed-accounts.mjs). */
const RESERVED_TAX_CODE = "0199999901";

/** Minimal valid 1x1 PNG buffer for document upload tests. */
const TINY_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6e8AAAAASUVORK5CYII=",
  "base64",
);

const AUTH_DIR = path.resolve(__dirname, "..", ".auth");

function uniqueDisposableEmail(tag: string): string {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return `e2e-a4-${tag}-${suffix}@tickeasy.test`;
}

/** Generates a 10-digit tax code unlikely to collide with seeded or prior test data. */
function uniqueTaxCode(): string {
  const digits = `${Date.now()}${Math.floor(Math.random() * 1000)}`.slice(-9);
  return `8${digits}`;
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
 * Registers and activates a fresh disposable buyer account via the real Identity BFF so
 * organizer application tests never mutate the 5 fixed E2E accounts.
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
        fullName: "E2E A4 Applicant",
        displayName: "E2E A4 Applicant",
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

async function signInAndOpenRegistration(
  page: Page,
  email: string,
  password: string,
): Promise<void> {
  const meProbe = page.waitForResponse(
    (res) =>
      res.request().method() === "GET" &&
      new URL(res.url()).pathname === "/api/identity/accounts/me",
  );
  await page.goto("/login?returnUrl=%2Forganizer%2Fregister", { waitUntil: "domcontentloaded" });
  await meProbe;

  const loginRes = await submitLoginForm(page, email, password);
  expect(loginRes.status()).toBe(200);
  await page.waitForURL(/\/organizer\/register(?:\?|$)/);
  await expect(page.getByRole("heading", { name: "Đăng ký ban tổ chức" })).toBeVisible();
}

async function uploadDocumentFile(
  page: Page,
  anchorId: string,
  fileName: string,
): Promise<void> {
  const uploadPromise = page.waitForResponse(
    (res) =>
      res.request().method() === "POST" &&
      new URL(res.url()).pathname === "/api/identity/organizer-applications/documents",
  );
  await page.locator(`#${anchorId} input[type="file"]`).setInputFiles({
    name: fileName,
    mimeType: "image/png",
    buffer: TINY_PNG_BUFFER,
  });
  const uploadRes = await uploadPromise;
  expect(uploadRes.status()).toBe(201);
}

/**
 * Walks through all 5 steps of the organizer registration wizard up to the Submit button,
 * verifying real banks and organizer contract master data along the way.
 */
async function fillFiveStepApplication(
  page: Page,
  params: {
    legalName: string;
    taxCode: string;
    displayName: string;
    email: string;
  },
): Promise<void> {
  // Step 1: Legal info + ID card documents (INDIVIDUAL default)
  await page.getByLabel("Tên pháp lý").fill(params.legalName);
  await page.getByLabel("Mã số thuế").fill(params.taxCode);
  await uploadDocumentFile(page, "application-field-idCardFront", "e2e-cccd-front.png");
  await uploadDocumentFile(page, "application-field-idCardBack", "e2e-cccd-back.png");

  const continueBtn = page.getByRole("button", { name: "Tiếp tục" });
  await expect(continueBtn).toBeEnabled();
  await continueBtn.click();

  // Step 2: Representative & Contact
  await expect(page.getByRole("heading", { name: "Người đại diện" })).toBeVisible();
  await page.getByLabel("Họ tên người đại diện").fill(params.legalName);
  await page.getByLabel("Số CCCD người đại diện").fill("079090001234");
  await page.getByLabel("Địa chỉ").fill("123 Nguyễn Huệ, Quận 1");
  await page.getByLabel("Mã tỉnh hoặc thành phố").fill("HCM");
  await page.getByLabel("Email liên hệ").fill(params.email);
  await page.getByLabel("Số điện thoại").fill("0901234567");

  await expect(continueBtn).toBeEnabled();
  const banksPromise = page.waitForResponse(
    (res) =>
      res.request().method() === "GET" &&
      new URL(res.url()).pathname === "/api/identity/banks",
  );
  await continueBtn.click();

  // Step 3: Payout (master data: real banks list from Identity)
  const banksRes = await banksPromise;
  expect(banksRes.status()).toBe(200);
  const banksPayload = (await banksRes.json()) as { data?: { code: string; name: string }[] };
  expect(Array.isArray(banksPayload.data)).toBe(true);
  expect((banksPayload.data ?? []).length).toBeGreaterThan(0);

  await expect(page.getByRole("heading", { name: "Tài khoản nhận tiền" })).toBeVisible();
  await page.locator("#application-field-bankCode button").click();
  await page.getByRole("option").first().click();

  await page.getByLabel("Số tài khoản").fill("1234567890");
  await page.getByLabel("Tên chủ tài khoản").fill(params.legalName);

  await expect(continueBtn).toBeEnabled();
  await continueBtn.click();

  // Step 4: Display
  await expect(page.getByRole("heading", { name: "Hiển thị" })).toBeVisible();
  await page.getByLabel("Tên hiển thị").fill(params.displayName);
  await page.getByLabel("Mô tả (không bắt buộc)").fill("Hồ sơ đăng ký BTC kiểm thử E2E A4.");

  await expect(continueBtn).toBeEnabled();
  await continueBtn.click();

  // Step 5: Contract (master data: real organizer contract from Identity)
  await expect(page.getByRole("heading", { name: "Hợp đồng dịch vụ ban tổ chức", exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Hợp đồng dịch vụ Ban tổ chức Tickeasy" })).toBeVisible();
  await expect(page.getByText(/Phiên bản v1\.0/)).toBeVisible();

  await page.getByText(/Tôi đã đọc và chấp thuận Hợp đồng dịch vụ ban tổ chức/).click();
  await expect(page.getByRole("button", { name: "Nộp hồ sơ" })).toBeEnabled();
}

test.describe("A4 — Organizer Application & Master Data (Banks, Contract)", () => {
  const env = loadE2eEnv();

  test("buyer completes 5-step organizer application, uploads documents, submits, and sees PENDING status", async ({
    page,
    baseURL,
    expectApiError,
  }) => {
    test.setTimeout(90_000);
    if (!baseURL) throw new Error("baseURL is required");

    const email = uniqueDisposableEmail("submit");
    const taxCode = uniqueTaxCode();
    const legalName = `e2e-a4-legal-${Date.now()}`;
    const displayName = `e2e-a4-org-${Date.now()}`;

    await createDisposableBuyer(baseURL, env, email, TEST_PASSWORD);

    // Fresh buyer has no membership and no organizer application yet (404 ERR_NOT_FOUND).
    expectApiError("ERR_NOT_FOUND");

    await signInAndOpenRegistration(page, email, TEST_PASSWORD);
    await fillFiveStepApplication(page, { legalName, taxCode, displayName, email });

    const submitPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === "/api/identity/organizer-applications/current/submit",
    );
    await page.getByRole("button", { name: "Nộp hồ sơ" }).click();
    const submitRes = await submitPromise;
    expect(submitRes.status()).toBe(200);

    // Redirects to read-only status page showing SUBMITTED ("Chờ duyệt") and masked sensitive fields.
    await page.waitForURL(/\/organizer\/application(?:\?|$)/);
    await expect(page.getByRole("heading", { name: "Hồ sơ đăng ký ban tổ chức" })).toBeVisible();
    await expect(page.getByText("Chờ duyệt", { exact: true })).toBeVisible();
    await expect(page.getByText(displayName)).toBeVisible();
    await expect(page.getByText("********1234")).toBeVisible();
    await expect(page.getByText("******7890")).toBeVisible();
    await expect(page.getByText("Đã chấp thuận hợp đồng phiên bản v1.0")).toBeVisible();

    // Revisiting /organizer/register while PENDING shows the in-review blocked state.
    await page.goto("/organizer/register", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Hồ sơ đang được xử lý" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Xem trạng thái hồ sơ" })).toBeVisible();
  });

  test("submitting with an already registered tax code returns ORG_APP_TAX_CODE_EXISTS and jumps to taxCode", async ({
    page,
    baseURL,
    expectApiError,
  }) => {
    test.setTimeout(90_000);
    if (!baseURL) throw new Error("baseURL is required");

    const email = uniqueDisposableEmail("duptax");
    const legalName = `e2e-a4-duptax-${Date.now()}`;
    const displayName = `e2e-a4-duptax-org-${Date.now()}`;

    await createDisposableBuyer(baseURL, env, email, TEST_PASSWORD);

    expectApiError("ERR_NOT_FOUND");
    expectApiError("ORG_APP_TAX_CODE_EXISTS");

    await signInAndOpenRegistration(page, email, TEST_PASSWORD);
    await fillFiveStepApplication(page, {
      legalName,
      taxCode: RESERVED_TAX_CODE,
      displayName,
      email,
    });

    const submitPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === "/api/identity/organizer-applications/current/submit",
    );
    await page.getByRole("button", { name: "Nộp hồ sơ" }).click();
    const submitRes = await submitPromise;
    expect(submitRes.status()).toBe(409);
    const body = (await submitRes.json()) as { code?: string };
    expect(body.code).toBe("ORG_APP_TAX_CODE_EXISTS");

    // Wizard jumps back to Step 1 and highlights the duplicate tax code error.
    await expect(
      page.getByRole("alert").filter({
        hasText:
          "Mã số thuế đã được dùng bởi một tổ chức đang hoạt động hoặc một hồ sơ đang chờ duyệt.",
      }),
    ).toBeVisible();
  });

  test.describe("existing organization member precondition", () => {
    test.use({ storageState: path.join(AUTH_DIR, "org-manager.json") });

    test("org-manager is blocked from registering a new organization", async ({ page }) => {
      const membershipPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/memberships/current",
      );
      await page.goto("/organizer/register", { waitUntil: "domcontentloaded" });
      const membershipRes = await membershipPromise;
      expect(membershipRes.status()).toBe(200);

      await expect(page.getByRole("heading", { name: "Bạn đã là thành viên một tổ chức" })).toBeVisible();
      await expect(page.getByText("E2E Tickeasy Org")).toBeVisible();
      await expect(page.getByRole("link", { name: "Vào không gian tổ chức" })).toBeVisible();
    });
  });

  test.describe("platform staff restriction", () => {
    test.use({ storageState: path.join(AUTH_DIR, "admin.json") });

    test("platform admin receives ORG_APP_PLATFORM_STAFF_FORBIDDEN when creating an application draft", async ({
      page,
      expectApiError,
    }) => {
      expectApiError("ERR_NOT_FOUND");
      expectApiError("ORG_APP_PLATFORM_STAFF_FORBIDDEN");

      const contractPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/organizer-contracts/current",
      );
      await page.goto("/organizer/register", { waitUntil: "domcontentloaded" });
      const contractRes = await contractPromise;
      expect(contractRes.status()).toBe(200);

      await expect(page.getByRole("heading", { name: "Đăng ký ban tổ chức" })).toBeVisible();

      const createPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === "/api/identity/organizer-applications",
      );
      const legalNameInput = page.getByLabel("Tên pháp lý");
      await legalNameInput.fill("e2e-a4-admin-blocked");
      await legalNameInput.blur();

      const createRes = await createPromise;
      expect(createRes.status()).toBe(403);
      const body = (await createRes.json()) as { code?: string };
      expect(body.code).toBe("ORG_APP_PLATFORM_STAFF_FORBIDDEN");

      await expect(page.getByText("Chưa lưu được nháp.")).toBeVisible();
    });
  });
});
