import path from "node:path";
import { test, expect } from "../fixtures/guard";
import { createBffContext, loadE2eEnv, readOtpFromOutbox } from "../helpers/auth";

const AUTH_DIR = path.resolve(__dirname, "..", ".auth");
const DISPOSABLE_PASSWORD = "E2e#AdminA7Test!9a";

const TINY_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6e8AAAAASUVORK5CYII=",
  "base64",
);

function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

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
 * Registers, verifies OTP, and returns the disposable account id + email via the real Identity BFF.
 * Never mutates the 5 fixed E2E accounts.
 */
async function createDisposableAccount(
  baseURL: string,
  env: Record<string, string>,
  tag: string,
): Promise<{ email: string; fullName: string; accountId: string }> {
  const suffix = uniqueSuffix();
  const email = `e2e-a7-${tag}-${suffix}@tickeasy.test`;
  const fullName = `e2e-a7-${tag}-${suffix}`;
  const api = await createBffContext(baseURL);
  try {
    const regRes = await api.post("/api/identity/registrations", {
      data: {
        fullName,
        displayName: fullName,
        email,
        password: DISPOSABLE_PASSWORD,
        termsAccepted: true,
        termsVersion: "v1.0",
      },
    });
    if (!regRes.ok()) {
      throw new Error(`Register ${email} failed: HTTP ${regRes.status()} ${await regRes.text()}`);
    }

    const otp = resolveOtp(env, email);
    const confirmRes = await api.post("/api/identity/email-verifications/confirm", {
      data: { email, otp },
    });
    if (!confirmRes.ok()) {
      throw new Error(`Confirm OTP ${email} failed: HTTP ${confirmRes.status()} ${await confirmRes.text()}`);
    }

    const loginRes = await api.post("/api/identity/sessions", {
      data: { email, password: DISPOSABLE_PASSWORD },
    });
    if (!loginRes.ok()) {
      throw new Error(`Login ${email} failed: HTTP ${loginRes.status()} ${await loginRes.text()}`);
    }
    const meRes = await api.get("/api/identity/accounts/me");
    const meJson = (await meRes.json()) as { data?: { id?: string } };
    const accountId = meJson.data?.id;
    if (!accountId) {
      throw new Error(`Missing account id from /api/identity/accounts/me for ${email}`);
    }
    return { email, fullName, accountId };
  } finally {
    await api.dispose();
  }
}

/**
 * Registers a disposable buyer and submits a complete `e2e-a7-*` organizer application via real BFF APIs.
 */
async function createSubmittedApplication(
  baseURL: string,
  env: Record<string, string>,
  tag: string,
): Promise<{
  applicationId: string;
  legalName: string;
  displayName: string;
  email: string;
  accountId: string;
}> {
  const suffix = uniqueSuffix();
  const email = `e2e-a7-${tag}-${suffix}@tickeasy.test`;
  const legalName = `e2e-a7-legal-${tag}-${suffix}`;
  const displayName = `e2e-a7-display-${tag}-${suffix}`;
  const taxCode = uniqueTaxCode();

  const api = await createBffContext(baseURL);
  try {
    const regRes = await api.post("/api/identity/registrations", {
      data: {
        fullName: `E2E A7 ${tag}`,
        displayName: `E2E A7 ${tag}`,
        email,
        password: DISPOSABLE_PASSWORD,
        termsAccepted: true,
        termsVersion: "v1.0",
      },
    });
    if (!regRes.ok()) {
      throw new Error(`Register ${email} failed: HTTP ${regRes.status()} ${await regRes.text()}`);
    }

    const otp = resolveOtp(env, email);
    const confirmRes = await api.post("/api/identity/email-verifications/confirm", {
      data: { email, otp },
    });
    if (!confirmRes.ok()) {
      throw new Error(`Confirm OTP ${email} failed: HTTP ${confirmRes.status()} ${await confirmRes.text()}`);
    }

    const loginRes = await api.post("/api/identity/sessions", {
      data: { email, password: DISPOSABLE_PASSWORD },
    });
    if (!loginRes.ok()) {
      throw new Error(`Login ${email} failed: HTTP ${loginRes.status()} ${await loginRes.text()}`);
    }

    const meRes = await api.get("/api/identity/accounts/me");
    const meJson = (await meRes.json()) as { data?: { id?: string } };
    const accountId = meJson.data?.id ?? "";

    const draftRes = await api.post("/api/identity/organizer-applications", { data: {} });
    if (!draftRes.ok()) {
      throw new Error(`Create draft failed: HTTP ${draftRes.status()} ${await draftRes.text()}`);
    }

    for (const docType of ["ID_CARD_FRONT", "ID_CARD_BACK"]) {
      const uploadRes = await api.post("/api/identity/organizer-applications/documents", {
        multipart: {
          documentType: docType,
          file: {
            name: `${docType.toLowerCase()}.png`,
            mimeType: "image/png",
            buffer: TINY_PNG_BUFFER,
          },
        },
      });
      if (!uploadRes.ok()) {
        throw new Error(`Upload ${docType} failed: HTTP ${uploadRes.status()} ${await uploadRes.text()}`);
      }
    }

    const contractRes = await api.get("/api/identity/organizer-contracts/current");
    const contractJson = (await contractRes.json()) as { data?: { version?: string } };
    const contractVersion = contractJson.data?.version ?? "v1.0";

    const updateRes = await api.put("/api/identity/organizer-applications/current", {
      data: {
        displayName,
        orgType: "INDIVIDUAL",
        description: `e2e-a7 description for ${displayName}`,
        legalName,
        taxCode,
        address: "123 E2E A7 Street, District 1",
        cityCode: "HCM",
        legalRepresentativeName: `E2E A7 Rep ${tag}`,
        idCardNumber: "079200001234",
        bankCode: "VCB",
        bankName: "Vietcombank",
        bankAccountNo: "1029384756",
        bankAccountHolder: "E2E A7 ORGANIZER",
        contactEmail: email,
        contactPhone: "0909000123",
      },
    });
    if (!updateRes.ok()) {
      throw new Error(`Update draft failed: HTTP ${updateRes.status()} ${await updateRes.text()}`);
    }

    const submitRes = await api.post("/api/identity/organizer-applications/current/submit", {
      data: { contractVersion, contractAccepted: true },
    });
    if (!submitRes.ok()) {
      throw new Error(`Submit application failed: HTTP ${submitRes.status()} ${await submitRes.text()}`);
    }
    const submitJson = (await submitRes.json()) as { data?: { id?: string } };
    const applicationId = submitJson.data?.id;
    if (!applicationId) {
      throw new Error("Missing application id from submit response");
    }

    return { applicationId, legalName, displayName, email, accountId };
  } finally {
    await api.dispose();
  }
}

async function createAdminBffContext(baseURL: string, env: Record<string, string>) {
  const api = await createBffContext(baseURL);
  const loginRes = await api.post("/api/identity/sessions", {
    data: { email: env.E2E_ADMIN_EMAIL, password: env.E2E_ADMIN_PASSWORD },
  });
  if (!loginRes.ok()) {
    await api.dispose();
    throw new Error(`Admin BFF login failed: HTTP ${loginRes.status()}`);
  }
  return api;
}

test.describe("Admin A7 — Organizations, Accounts & Organizer Application Review", () => {
  test.use({ storageState: path.join(AUTH_DIR, "admin.json") });

  test("duyệt hồ sơ BTC đầu-cuối (nhận xử lý → trả hàng đợi → nhận lại → duyệt) & đọc SLA review từ Identity", async ({
    page,
    baseURL,
  }) => {
    test.setTimeout(60_000);
    const env = loadE2eEnv();
    const app = await createSubmittedApplication(baseURL!, env, "approve");

    // Verify Identity SLA review parameter endpoint (b1/G7) returns 200.
    const adminApi = await createAdminBffContext(baseURL!, env);
    try {
      const slaRes = await adminApi.get("/api/identity/admin/system-parameters/review");
      expect(slaRes.status()).toBe(200);
      const slaJson = (await slaRes.json()) as {
        data?: { group?: string; values?: { organizerApplicationSlaBusinessDays?: number } };
      };
      expect(slaJson.data?.group).toBe("review");
      expect(typeof slaJson.data?.values?.organizerApplicationSlaBusinessDays).toBe("number");
    } finally {
      await adminApi.dispose();
    }

    const listPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/admin/organizer-applications" &&
        new URL(res.url()).searchParams.get("status") === "PENDING" &&
        new URL(res.url()).searchParams.get("size") === "50",
    );
    await page.goto("/admin/organizer-applications", { waitUntil: "domcontentloaded" });
    expect((await listPromise).status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Hồ sơ ban tổ chức" })).toBeVisible();

    // Search for the disposable application and open its review page.
    await page.getByRole("searchbox", { name: "Tên pháp lý hoặc mã số thuế" }).fill(app.legalName);
    const searchListPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/admin/organizer-applications" &&
        new URL(res.url()).searchParams.get("q") === app.legalName,
    );
    await page.getByRole("button", { name: "Tìm", exact: true }).click();
    expect((await searchListPromise).status()).toBe(200);

    await expect(page.getByRole("button", { name: app.legalName })).toBeVisible();
    await page.getByRole("button", { name: app.legalName }).click();
    const drawer = page.getByRole("dialog");
    await expect(drawer).toBeVisible();
    const openDetailLink = drawer.getByRole("link", { name: "Mở trang chi tiết" });
    await expect(openDetailLink).toHaveAttribute(
      "href",
      new RegExp(`/admin/organizer-applications/${app.applicationId}$`),
    );
    await Promise.all([
      page.waitForURL(new RegExp(`/admin/organizer-applications/${app.applicationId}$`), {
        waitUntil: "commit",
      }),
      openDetailLink.click(),
    ]);
    await expect(page.getByRole("heading", { name: app.legalName })).toBeVisible();

    // 1. Claim
    const claimRes1 = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === `/api/identity/admin/organizer-applications/${app.applicationId}/claim`,
    );
    await page.getByRole("button", { name: "Nhận xử lý" }).click();
    expect((await claimRes1).status()).toBe(200);
    await expect(page.getByRole("button", { name: "Trả về hàng đợi" })).toBeVisible();

    // 2. Release back to queue
    const releaseRes = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === `/api/identity/admin/organizer-applications/${app.applicationId}/release`,
    );
    await page.getByRole("button", { name: "Trả về hàng đợi" }).click();
    expect((await releaseRes).status()).toBe(200);
    await expect(page.getByRole("button", { name: "Nhận xử lý" })).toBeVisible();

    // 3. Re-claim, tick all approval criteria, and approve
    const claimRes2 = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === `/api/identity/admin/organizer-applications/${app.applicationId}/claim`,
    );
    await page.getByRole("button", { name: "Nhận xử lý" }).click();
    expect((await claimRes2).status()).toBe(200);
    await expect(page.getByRole("button", { name: "Trả về hàng đợi" })).toBeVisible();

    const checkboxes = page.getByRole("checkbox");
    await expect(checkboxes.first()).toBeVisible();
    const count = await checkboxes.count();
    expect(count).toBeGreaterThan(0);
    for (let i = 0; i < count; i += 1) {
      await checkboxes.nth(i).check();
    }

    const approveRes = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === `/api/identity/admin/organizer-applications/${app.applicationId}/approve`,
    );
    await page.getByRole("button", { name: "Duyệt hồ sơ" }).click();
    expect((await approveRes).status()).toBe(200);

    await expect(page.getByText("Hồ sơ đã có kết quả (Đã duyệt), không còn thao tác nào.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Nhật ký thao tác" })).toBeVisible();
  });

  test("từ chối hồ sơ BTC & bắt lỗi nghiệp vụ ADMIN_ORG_APP_INVALID_STATE khi trạng thái cũ", async ({
    page,
    baseURL,
    expectApiError,
  }) => {
    test.setTimeout(60_000);
    const env = loadE2eEnv();
    const app = await createSubmittedApplication(baseURL!, env, "reject");

    const detailPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === `/api/identity/admin/organizer-applications/${app.applicationId}`,
    );
    await page.goto(`/admin/organizer-applications/${app.applicationId}`, { waitUntil: "domcontentloaded" });
    expect((await detailPromise).status()).toBe(200);

    // Claim the application in UI.
    const claimRes = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === `/api/identity/admin/organizer-applications/${app.applicationId}/claim`,
    );
    await page.getByRole("button", { name: "Nhận xử lý" }).click();
    expect((await claimRes).status()).toBe(200);

    // Open Reject dialog, pick reason & fill note, then confirm.
    await page.getByRole("button", { name: "Từ chối" }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("radio").first().check();
    await dialog.getByRole("textbox").fill("e2e-a7 rejection test reason");

    const rejectRes = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === `/api/identity/admin/organizer-applications/${app.applicationId}/rejections`,
    );
    await dialog.getByRole("button", { name: "Từ chối" }).click();
    expect((await rejectRes).status()).toBe(201);
    await expect(page.getByText("Hồ sơ đã có kết quả (Từ chối), không còn thao tác nào.")).toBeVisible();

    // Business error: create another app, open it in UI while PENDING, reject it via background API, then click "Nhận xử lý" in stale UI.
    const staleApp = await createSubmittedApplication(baseURL!, env, "stale");
    await page.goto(`/admin/organizer-applications/${staleApp.applicationId}`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("button", { name: "Nhận xử lý" })).toBeVisible();

    const adminApi = await createAdminBffContext(baseURL!, env);
    try {
      const bgClaim = await adminApi.post(`/api/identity/admin/organizer-applications/${staleApp.applicationId}/claim`);
      expect(bgClaim.status()).toBe(200);
      const bgReject = await adminApi.post(
        `/api/identity/admin/organizer-applications/${staleApp.applicationId}/rejections`,
        { data: { reason: "OTHER", note: "e2e-a7 background reject" } },
      );
      expect(bgReject.status()).toBe(201);
    } finally {
      await adminApi.dispose();
    }

    expectApiError("ADMIN_ORG_APP_INVALID_STATE");
    const staleClaimRes = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === `/api/identity/admin/organizer-applications/${staleApp.applicationId}/claim`,
    );
    await page.getByRole("button", { name: "Nhận xử lý" }).click();
    expect((await staleClaimRes).status()).toBe(409);
    await expect(
      page
        .getByText("Trạng thái hồ sơ đã thay đổi nên không thực hiện được thao tác này. Dữ liệu trên màn hình đã được làm mới.")
        .first(),
    ).toBeVisible();
  });

  test("quản lý tổ chức: danh sách mặc định 200, gỡ nội dung hiển thị, tạm khóa (kèm lỗi ADMIN_ORG_ALREADY_SUSPENDED) & mở khóa", async ({
    page,
    baseURL,
    expectApiError,
  }) => {
    test.setTimeout(60_000);
    const env = loadE2eEnv();
    const app = await createSubmittedApplication(baseURL!, env, "org");

    // Approve disposable org via admin API so it appears in /admin/organizations.
    const adminApi = await createAdminBffContext(baseURL!, env);
    try {
      const claim = await adminApi.post(`/api/identity/admin/organizer-applications/${app.applicationId}/claim`);
      expect(claim.status()).toBe(200);
      const approve = await adminApi.post(`/api/identity/admin/organizer-applications/${app.applicationId}/approve`);
      expect(approve.status()).toBe(200);

      // 1. Unfiltered organizations list returns 200.
      const listPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/admin/organizations" &&
          new URL(res.url()).searchParams.get("status") === "ACTIVE" &&
          new URL(res.url()).searchParams.get("size") === "50",
      );
      await page.goto("/admin/organizations", { waitUntil: "domcontentloaded" });
      expect((await listPromise).status()).toBe(200);
      await expect(page.getByRole("heading", { name: "Tổ chức" })).toBeVisible();

      // Search & navigate to detail page.
      await page.getByRole("searchbox", { name: "Tìm tổ chức" }).fill(app.legalName);
      await page.getByRole("button", { name: "Tìm", exact: true }).click();
      await expect(page.getByRole("button", { name: app.legalName })).toBeVisible();
      await page.getByRole("button", { name: app.legalName }).click();
      await page.getByRole("link", { name: "Mở trang chi tiết" }).click();

      await page.waitForURL(new RegExp(`/admin/organizations/${app.applicationId}$`));
      await expect(page.getByRole("heading", { name: app.displayName })).toBeVisible();

      // 2. Remove display content (DESCRIPTION).
      await page.getByRole("button", { name: "Gỡ thông tin hiển thị" }).click();
      const removeDialog = page.getByRole("alertdialog");
      await expect(removeDialog).toBeVisible();
      await removeDialog.getByRole("radio", { name: /Mô tả:/ }).check();
      await removeDialog.getByLabel("Lý do gỡ").fill("e2e-a7 remove description");

      const removeRes = page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === `/api/identity/admin/organizations/${app.applicationId}/content-removals`,
      );
      await removeDialog.getByRole("button", { name: "Gỡ thông tin" }).click();
      expect((await removeRes).status()).toBe(201);
      await expect(removeDialog).toBeHidden();

      // 3. Stale suspend dialog → expect ADMIN_ORG_ALREADY_SUSPENDED (409) & Vietnamese error text.
      await page.getByRole("button", { name: "Tạm khóa tổ chức" }).click();
      const suspendDialog = page.getByRole("alertdialog");
      await expect(suspendDialog).toBeVisible();
      await suspendDialog.getByLabel("Lý do tạm khóa").fill("e2e-a7 stale suspend attempt");

      // Suspend in background via API first so the UI dialog triggers real 409 ADMIN_ORG_ALREADY_SUSPENDED.
      const bgSuspend = await adminApi.post(`/api/identity/admin/organizations/${app.applicationId}/suspend`, {
        data: { reason: "e2e-a7 background suspend" },
      });
      expect(bgSuspend.status()).toBe(200);

      expectApiError("ADMIN_ORG_ALREADY_SUSPENDED");
      const staleSuspendRes = page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === `/api/identity/admin/organizations/${app.applicationId}/suspend`,
      );
      await suspendDialog.getByRole("button", { name: "Tạm khóa tổ chức" }).click();
      expect((await staleSuspendRes).status()).toBe(409);
      await expect(
        suspendDialog.getByText("Tổ chức đã bị tạm khóa trước đó. Dữ liệu đã được tải lại."),
      ).toBeVisible();

      // Close stale dialog; page has refreshed to SUSPENDED state.
      await suspendDialog.getByRole("button", { name: "Hủy" }).click();
      await expect(page.getByRole("button", { name: "Mở khóa tổ chức" })).toBeVisible();

      // 4. Reactivate organization via UI.
      await page.getByRole("button", { name: "Mở khóa tổ chức" }).click();
      const unsuspendDialog = page.getByRole("alertdialog");
      await expect(unsuspendDialog).toBeVisible();
      await unsuspendDialog.getByLabel("Lý do mở khóa").fill("e2e-a7 reactivate org");

      const reactivateRes = page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === `/api/identity/admin/organizations/${app.applicationId}/reactivate`,
      );
      await unsuspendDialog.getByRole("button", { name: "Mở khóa tổ chức" }).click();
      expect((await reactivateRes).status()).toBe(200);
      await expect(unsuspendDialog).toBeHidden();
      await expect(page.getByRole("button", { name: "Tạm khóa tổ chức" })).toBeVisible();
      await expect(page.getByText("e2e-a7 reactivate org").first()).toBeVisible();
    } finally {
      await adminApi.dispose();
    }
  });

  test("quản lý tài khoản: danh sách mặc định 200, bảo vệ admin tự khóa, khóa (kèm lỗi ADMIN_ACCOUNT_ALREADY_LOCKED) & mở khóa", async ({
    page,
    baseURL,
    expectApiError,
  }) => {
    test.setTimeout(60_000);
    const env = loadE2eEnv();
    const user = await createDisposableAccount(baseURL!, env, "user");
    const adminApi = await createAdminBffContext(baseURL!, env);

    try {
      // 1. Unfiltered accounts list returns 200 with tab counts.
      const listPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/admin/accounts" &&
          new URL(res.url()).searchParams.get("status") === "ACTIVE" &&
          new URL(res.url()).searchParams.get("size") === "50",
      );
      await page.goto("/admin/users", { waitUntil: "domcontentloaded" });
      expect((await listPromise).status()).toBe(200);
      await expect(page.getByRole("heading", { name: "Người dùng" })).toBeVisible();

      // 2. Verify platform admin self-lock protection on e2e.admin@tickeasy.test.
      await page.getByRole("searchbox", { name: "Tìm người dùng" }).fill(env.E2E_ADMIN_EMAIL);
      await page.getByRole("button", { name: "Tìm", exact: true }).click();
      await page.getByRole("button", { name: "E2E Platform Admin", exact: true }).click();
      await page.getByRole("link", { name: "Mở trang chi tiết" }).click();
      await expect(page.getByText("Tài khoản Quản lý nền tảng không khóa được tại màn này.")).toBeVisible();
      await expect(page.getByRole("button", { name: "Khóa tài khoản" })).toBeHidden();

      // 3. Open disposable user detail page.
      await page.goto(`/admin/users/${user.accountId}`, { waitUntil: "domcontentloaded" });
      await expect(page.getByRole("heading", { name: user.fullName })).toBeVisible();

      // Open Lock dialog, lock in background, then confirm in UI → real 409 ADMIN_ACCOUNT_ALREADY_LOCKED.
      await page.getByRole("button", { name: "Khóa tài khoản" }).click();
      const lockDialog = page.getByRole("alertdialog");
      await expect(lockDialog).toBeVisible();
      await lockDialog.getByLabel("Lý do khóa").fill("e2e-a7 stale lock attempt");

      const bgLock = await adminApi.post(`/api/identity/admin/accounts/${user.accountId}/lock`, {
        data: { reason: "e2e-a7 background lock" },
      });
      expect(bgLock.status()).toBe(200);

      expectApiError("ADMIN_ACCOUNT_ALREADY_LOCKED");
      const staleLockRes = page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === `/api/identity/admin/accounts/${user.accountId}/lock`,
      );
      await lockDialog.getByRole("button", { name: "Khóa tài khoản" }).click();
      expect((await staleLockRes).status()).toBe(409);
      await expect(
        lockDialog.getByText("Tài khoản đã bị khóa trước đó. Dữ liệu đã được tải lại."),
      ).toBeVisible();

      await lockDialog.getByRole("button", { name: "Hủy" }).click();
      await expect(page.getByRole("button", { name: "Mở khóa tài khoản" })).toBeVisible();

      // 4. Unlock account via UI.
      await page.getByRole("button", { name: "Mở khóa tài khoản" }).click();
      const unlockDialog = page.getByRole("alertdialog");
      await expect(unlockDialog).toBeVisible();
      await unlockDialog.getByLabel("Lý do mở khóa").fill("e2e-a7 unlock user");

      const unlockRes = page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === `/api/identity/admin/accounts/${user.accountId}/unlock`,
      );
      await unlockDialog.getByRole("button", { name: "Mở khóa tài khoản" }).click();
      expect((await unlockRes).status()).toBe(200);
      await expect(unlockDialog).toBeHidden();
      await expect(page.getByRole("button", { name: "Khóa tài khoản" })).toBeVisible();
      await expect(page.getByText("e2e-a7 unlock user").first()).toBeVisible();
    } finally {
      await adminApi.dispose();
    }
  });

  test("tìm kiếm toàn nền tảng (/admin/search) trả 200 và hiển thị kết quả tổ chức", async ({ page }) => {
    await page.goto("/admin/organizations", { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Tổ chức" })).toBeVisible();

    const searchInput = page.getByRole("combobox", { name: "Tìm kiếm toàn nền tảng" });
    const searchRes = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/admin/search" &&
        new URL(res.url()).searchParams.get("q") === "E2E Tickeasy",
    );
    await searchInput.fill("E2E Tickeasy");
    expect((await searchRes).status()).toBe(200);
    await expect(page.getByRole("option", { name: /E2E Tickeasy Organizer/ })).toBeVisible();
  });
});

test.describe("Admin A7 — Bảo vệ quyền truy cập non-admin", () => {
  test.use({ storageState: path.join(AUTH_DIR, "buyer.json") });

  test("tài khoản buyer vào /admin/organizations bị chặn 403 IDENTITY_PLATFORM_STAFF_REQUIRED", async ({
    page,
    expectApiError,
  }) => {
    expectApiError("IDENTITY_PLATFORM_STAFF_REQUIRED");
    const staffProbe = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/platform-staff/me",
    );
    await page.goto("/admin/organizations", { waitUntil: "domcontentloaded" });
    expect((await staffProbe).status()).toBe(403);
    await expect(page.getByRole("heading", { name: "Tổ chức" })).toBeHidden();
  });
});
