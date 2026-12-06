import path from "node:path";
import { test, expect } from "../fixtures/guard";
import { createBffContext, loadE2eEnv } from "../helpers/auth";

const AUTH_DIR = path.resolve(__dirname, "..", ".auth");

async function restoreOrgDescription(
  baseURL: string,
  originalDescription: string | null,
): Promise<void> {
  const managerApi = await createBffContext(
    baseURL,
    path.join(AUTH_DIR, "org-manager.json"),
  );
  try {
    await managerApi.patch("/api/identity/organizations/current", {
      data: { description: originalDescription },
    });
  } finally {
    await managerApi.dispose();
  }
}

test.describe("A6 — Organization profile, legal info, documents, and step-up OTP", () => {
  test.use({ storageState: path.join(AUTH_DIR, "org-manager.json") });

  test("loads real profile, updates display info, views legal document, and checks closure eligibility", async ({
    page,
    baseURL,
  }) => {
    const env = loadE2eEnv();
    const resolvedBaseURL = baseURL ?? env.E2E_WEB_URL ?? "http://localhost:3000";

    const orgResPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/organizations/current",
    );
    const legalResPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/organizations/current/legal-profile",
    );
    const membersResPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/organizations/current/members",
    );
    const changeReqResPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/organizations/current/change-requests",
    );
    const pendingTransferResPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname ===
          "/api/identity/organizations/current/representative-transfers/pending",
    );
    const closureEligibilityResPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname ===
          "/api/identity/organizations/current/closure-eligibility",
    );

    await page.goto("/org/profile", { waitUntil: "domcontentloaded" });

    expect((await orgResPromise).status()).toBe(200);
    expect((await legalResPromise).status()).toBe(200);
    expect((await membersResPromise).status()).toBe(200);
    expect((await changeReqResPromise).status()).toBe(200);
    expect((await pendingTransferResPromise).status()).toBe(200);
    const closureEligibilityRes = await closureEligibilityResPromise;
    expect(closureEligibilityRes.status()).toBe(200);
    const closureEligibilityBody = (await closureEligibilityRes.json()) as {
      data?: { eligible?: boolean; reasons?: Array<{ code?: string }> };
    };
    const isEligible = Boolean(closureEligibilityBody.data?.eligible);

    await expect(page.getByRole("heading", { name: "Hồ sơ tổ chức", exact: true })).toBeVisible();
    // Mock banner must be gone
    await expect(page.getByText("Dữ liệu và thao tác đang được mô phỏng")).toHaveCount(0);

    // 1. Display section: edit description, save, then restore original value
    const descriptionInput = page.getByLabel(/Mô tả/);
    await expect(descriptionInput).toBeVisible();
    const originalDescription = await descriptionInput.inputValue();
    const updatedDescription = `${originalDescription} [e2e-a6]`.trim();
    let needsRestore = false;

    try {
      await descriptionInput.fill(updatedDescription);
      needsRestore = true;

      const saveResPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "PATCH" &&
          new URL(res.url()).pathname === "/api/identity/organizations/current",
      );
      await page.getByRole("button", { name: "Lưu thông tin hiển thị" }).click();
      expect((await saveResPromise).status()).toBe(200);
      await expect(page.getByText("Đã lưu. Thông tin mới có hiệu lực ngay.")).toBeVisible();

      // Restore original description via UI
      await descriptionInput.fill(originalDescription);
      const restoreResPromise = page.waitForResponse(
        (res) =>
          res.request().method() === "PATCH" &&
          new URL(res.url()).pathname === "/api/identity/organizations/current",
      );
      await page.getByRole("button", { name: "Lưu thông tin hiển thị" }).click();
      expect((await restoreResPromise).status()).toBe(200);
      await expect(page.getByText("Đã lưu. Thông tin mới có hiệu lực ngay.")).toBeVisible();
      needsRestore = false;
    } finally {
      if (needsRestore) {
        await restoreOrgDescription(resolvedBaseURL, originalDescription || null);
      }
    }

    // 2. Legal section: real legalRepresentativeName & presigned document viewer
    const legalSection = page.locator("section", {
      has: page.getByRole("heading", { name: "Pháp lý và tài khoản nhận tiền" }),
    });
    await expect(legalSection.getByText("E2E Tickeasy Organizer", { exact: true })).toBeVisible();
    await expect(legalSection.getByText("E2E Org Manager")).toBeVisible();
    await expect(legalSection.getByText("0199999901")).toBeVisible();

    const docResPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname ===
          "/api/identity/organizations/current/documents/ID_CARD_FRONT",
    );
    await legalSection.getByRole("button", { name: /Xem giấy tờ.*CCCD \/ CMND mặt trước/ }).click();
    expect((await docResPromise).status()).toBe(200);

    const docDialog = page.getByRole("dialog", { name: "CCCD / CMND mặt trước" });
    await expect(docDialog).toBeVisible();
    await expect(docDialog.getByRole("img", { name: "CCCD / CMND mặt trước" })).toBeVisible();
    await docDialog.getByRole("button", { name: "Đóng" }).click();
    await expect(docDialog).toHaveCount(0);

    // 3. Representative section
    const repSection = page.locator("section", {
      has: page.getByRole("heading", { name: "Người đại diện", exact: true }),
    });
    await expect(repSection.getByText("E2E Org Manager")).toBeVisible();
    await expect(repSection.getByRole("button", { name: "Chuyển Người đại diện" })).toBeDisabled();

    // 4. Closure section: real gRPC eligibility check (Catalog + Analytics)
    const closureSection = page.locator("section", {
      has: page.getByRole("heading", { name: "Yêu cầu đóng tổ chức" }),
    });
    await expect(closureSection.getByText("Chưa thể kiểm tra")).toHaveCount(0);
    await expect(
      closureSection.getByText(/Hệ thống kiểm tra điều kiện đóng tổ chức đang tạm thời không khả dụng/),
    ).toHaveCount(0);
    await expect(closureSection.getByText(/Đã đủ điều kiện|Cần xử lý/)).toHaveCount(3);
    if (isEligible) {
      await expect(
        closureSection.getByRole("button", { name: "Yêu cầu đóng tổ chức" }),
      ).toBeEnabled();
    } else {
      await expect(
        closureSection.getByRole("button", { name: "Yêu cầu đóng tổ chức" }),
      ).toBeDisabled();
    }

    // Verify POST /closure-requests enforces real eligibility without mutating fixed test org
    if (!isEligible) {
      const managerApi = await createBffContext(
        resolvedBaseURL,
        path.join(AUTH_DIR, "org-manager.json"),
      );
      try {
        const closureRes = await managerApi.post(
          "/api/identity/organizations/current/closure-requests",
          { data: { reason: "E2E A2 eligibility enforcement check" } },
        );
        expect(closureRes.status()).toBe(409);
        const body = (await closureRes.json()) as { error?: { code?: string } };
        expect(body.error?.code).toBe("ORG_CLOSURE_NOT_ELIGIBLE");
      } finally {
        await managerApi.dispose();
      }
    }
  });

  test("validates legal change form and rejects invalid step-up OTP", async ({
    page,
    expectApiError,
  }) => {
    const legalResPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "GET" &&
        new URL(res.url()).pathname === "/api/identity/organizations/current/legal-profile",
    );
    await page.goto("/org/profile", { waitUntil: "domcontentloaded" });
    expect((await legalResPromise).status()).toBe(200);

    await page.getByRole("button", { name: "Yêu cầu thay đổi" }).click();
    const dialog = page.getByRole("dialog", {
      name: "Yêu cầu thay đổi pháp lý và tài khoản nhận tiền",
    });
    await expect(dialog).toBeVisible();

    // Client validation when reason is empty
    await dialog.getByRole("button", { name: "Xem lại và xác thực OTP" }).click();
    await expect(
      dialog
        .getByRole("alert")
        .filter({ hasText: "Nhập lý do thay đổi để người duyệt đối chiếu hồ sơ." }),
    ).toBeVisible();

    // Change address + provide reason -> advance to OTP step (no supporting doc required for address)
    const addressInput = dialog.getByLabel("Địa chỉ");
    const currentAddress = await addressInput.inputValue();
    await addressInput.fill(`${currentAddress} - E2E A6`);
    await dialog.getByLabel("Lý do thay đổi").fill("E2E A6 kiểm chứng bước xác thực OTP");
    await dialog.getByRole("button", { name: "Xem lại và xác thực OTP" }).click();

    // Mock OTP banner must not be shown
    await expect(dialog.getByText("Chế độ mô phỏng: mã thử nghiệm là 123456")).toHaveCount(0);

    // Send real step-up OTP via Identity
    const sendOtpResPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname === "/api/identity/accounts/me/verifications",
    );
    await dialog.getByRole("button", { name: "Gửi mã xác thực" }).click();
    expect((await sendOtpResPromise).status()).toBe(201);

    // Submit wrong OTP and verify BE error code + UI message
    expectApiError("AUTH_OTP_INVALID_OR_EXPIRED");
    const otpBoxes = dialog.getByRole("group", { name: "Mã xác thực" }).getByRole("textbox");
    for (let i = 0; i < 6; i += 1) {
      await otpBoxes.nth(i).fill("0");
    }

    const confirmResPromise = page.waitForResponse(
      (res) =>
        res.request().method() === "POST" &&
        new URL(res.url()).pathname.endsWith("/confirmation") &&
        new URL(res.url()).pathname.startsWith("/api/identity/accounts/me/verifications/"),
    );
    await dialog.getByRole("button", { name: "Xác thực và xác nhận" }).click();
    expect((await confirmResPromise).status()).toBe(400);

    await expect(
      dialog
        .getByRole("alert")
        .filter({ hasText: "Mã xác thực không đúng hoặc đã hết hạn. Vui lòng kiểm tra lại." }),
    ).toBeVisible();
  });
});
