import { spawnSync } from "node:child_process";
import path from "node:path";
import { test, expect } from "../fixtures/guard";
import {
  createBffContext,
  loadE2eEnv,
  readOtpFromOutbox,
  submitLoginForm,
} from "../helpers/auth";

const AUTH_DIR = path.resolve(__dirname, "..", ".auth");
const DISPOSABLE_PASSWORD = "E2e#OrgMembersA5!9a";

function uniqueDisposableEmail(tag: string): string {
  const suffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return `e2e-a5-${tag}-${suffix}@tickeasy.test`;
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

/** Reads the raw invitation token from Identity's dev `outbox_events` table. */
function readInvitationTokenFromOutbox(dbUrl: string, invitationId: string): string {
  const escapedId = invitationId.replace(/'/g, "''");
  const sql =
    "SELECT payload->>'invitationUrl' " +
    "FROM outbox_events " +
    "WHERE aggregate_type = 'ORGANIZATION_INVITATION' " +
    `  AND aggregate_id = '${escapedId}' ` +
    "  AND event_type = 'ORGANIZATION_INVITATION_SENT' " +
    "ORDER BY created_at DESC LIMIT 1;";

  const psqlRes = spawnSync(
    "psql",
    [dbUrl, "-v", "ON_ERROR_STOP=1", "-t", "-A", "-c", sql],
    { encoding: "utf8" },
  );

  let output = "";
  if (!psqlRes.error && psqlRes.status === 0) {
    output = psqlRes.stdout ?? "";
  } else {
    const pyScript = [
      "import os, psycopg",
      "with psycopg.connect(os.environ['E2E_PG_URL'], autocommit=True) as conn:",
      "  with conn.cursor() as cur:",
      "    cur.execute(os.environ['E2E_PG_SQL'])",
      "    row = cur.fetchone()",
      "    if row and row[0]:",
      "      print(row[0])",
    ].join("\n");
    const pyRes = spawnSync("python", ["-c", pyScript], {
      encoding: "utf8",
      env: { ...process.env, E2E_PG_URL: dbUrl, E2E_PG_SQL: sql },
    });
    if (pyRes.error || pyRes.status !== 0) {
      throw new Error(
        `Failed to query invitation outbox via psql/python psycopg: ${pyRes.stderr || pyRes.error?.message || "unknown error"}`,
      );
    }
    output = pyRes.stdout ?? "";
  }

  const url = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  if (!url) {
    throw new Error(`Could not find ORGANIZATION_INVITATION_SENT outbox row for ${invitationId}`);
  }
  const match = /\/invitations\/([^/?#]+)$/.exec(url);
  if (!match) {
    throw new Error(`Unexpected invitationUrl format in outbox_events: "${url}"`);
  }
  return match[1];
}

async function createDisposableAccount(
  baseURL: string,
  env: Record<string, string>,
  email: string,
  fullName: string,
): Promise<void> {
  const guestApi = await createBffContext(baseURL);
  try {
    const regRes = await guestApi.post("/api/identity/registrations", {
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
      throw new Error(
        `Failed to register ${email}: HTTP ${regRes.status()} ${await regRes.text()}`,
      );
    }

    const otp = resolveOtp(env, email);
    const confirmRes = await guestApi.post("/api/identity/email-verifications/confirm", {
      data: { email, otp },
    });
    if (!confirmRes.ok()) {
      throw new Error(
        `Failed to confirm OTP for ${email}: HTTP ${confirmRes.status()} ${await confirmRes.text()}`,
      );
    }
  } finally {
    await guestApi.dispose();
  }
}

async function inviteViaManagerApi(
  baseURL: string,
  email: string,
  roleCode: "ORG_MANAGER" | "EVENT_MANAGER" | "CHECKIN_STAFF",
): Promise<{ id: string }> {
  const managerApi = await createBffContext(
    baseURL,
    path.join(AUTH_DIR, "org-manager.json"),
  );
  try {
    const res = await managerApi.post("/api/identity/organizations/current/invitations", {
      data: { email, roleCode },
    });
    if (!res.ok()) {
      throw new Error(
        `Failed to invite ${email}: HTTP ${res.status()} ${await res.text()}`,
      );
    }
    const body = (await res.json()) as { data: { id: string } };
    return body.data;
  } finally {
    await managerApi.dispose();
  }
}

async function removeMemberByEmailIfPresent(baseURL: string, email: string): Promise<void> {
  const managerApi = await createBffContext(
    baseURL,
    path.join(AUTH_DIR, "org-manager.json"),
  );
  try {
    const listRes = await managerApi.get("/api/identity/organizations/current/members");
    if (!listRes.ok()) return;
    const listBody = (await listRes.json()) as {
      data?: Array<{ membershipId: string; email: string; status: string }>;
    };
    const target = listBody.data?.find(
      (m) => m.email.toLowerCase() === email.toLowerCase() && m.status === "ACTIVE",
    );
    if (!target) return;
    await managerApi.delete(
      `/api/identity/organizations/current/members/${encodeURIComponent(target.membershipId)}`,
    );
  } finally {
    await managerApi.dispose();
  }
}

test.describe("A5 — Organization members, leave organization, and workspace guard", () => {
  test.describe("org-manager flows", () => {
    test.use({ storageState: path.join(AUTH_DIR, "org-manager.json") });

    test("views members, invites & revokes, and blocks representative from leaving", async ({
      page,
      expectApiError,
    }) => {
      const membersResponse = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/organizations/current/members",
      );
      await page.goto("/org/members", { waitUntil: "domcontentloaded" });
      expect((await membersResponse).status()).toBe(200);

      await expect(page.getByRole("heading", { name: "Nhân sự", exact: true })).toBeVisible();
      const memberTable = page.getByRole("table", { name: "Danh sách nhân sự" });
      await expect(memberTable.getByText("e2e.org-manager@tickeasy.test")).toBeVisible();
      await expect(memberTable.getByText("e2e.event-manager@tickeasy.test")).toBeVisible();
      await expect(memberTable.getByText("e2e.checkin-staff@tickeasy.test")).toBeVisible();
      await expect(memberTable.getByText("Tất cả sự kiện")).toBeVisible();

      // Representative cannot leave organization without transferring representative role first
      expectApiError("ORG_REPRESENTATIVE_CANNOT_LEAVE");
      await page.getByRole("button", { name: "Rời tổ chức" }).click();
      const leaveDialog = page.getByRole("alertdialog");
      await expect(leaveDialog).toBeVisible();
      const leaveRes = page.waitForResponse(
        (res) =>
          res.request().method() === "DELETE" &&
          new URL(res.url()).pathname === "/api/identity/memberships/current",
      );
      await leaveDialog.getByRole("button", { name: "Rời tổ chức" }).click();
      expect((await leaveRes).status()).toBe(409);
      await expect(
        page
          .getByRole("alert")
          .filter({ hasText: "Người đại diện phải chuyển tư cách trước khi rời tổ chức." }),
      ).toBeVisible();

      // Invite a disposable email and revoke it cleanly
      const invitedEmail = uniqueDisposableEmail("invite");
      await page.getByRole("button", { name: "Mời nhân sự" }).click();
      const inviteDialog = page.getByRole("dialog", { name: "Mời nhân sự" });
      await inviteDialog.getByLabel("Email").fill(invitedEmail);
      await inviteDialog.getByLabel("Vai trò").selectOption("CHECKIN_STAFF");

      const inviteRes = page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === "/api/identity/organizations/current/invitations",
      );
      await inviteDialog.getByRole("button", { name: "Gửi lời mời" }).click();
      expect((await inviteRes).status()).toBe(201);

      await expect(page.getByText(invitedEmail)).toBeVisible();
      await page.getByRole("checkbox", { name: `Chọn lời mời ${invitedEmail}` }).check();

      const revokeRes = page.waitForResponse(
        (res) =>
          res.request().method() === "DELETE" &&
          new URL(res.url()).pathname.startsWith("/api/identity/organizations/current/invitations/"),
      );
      await page.getByRole("button", { name: "Thu hồi 1 lời mời" }).click();
      expect((await revokeRes).status()).toBe(200);
      await expect(page.getByText(invitedEmail)).toHaveCount(0);
    });
  });

  test.describe("event-manager read-only access", () => {
    test.use({ storageState: path.join(AUTH_DIR, "event-manager.json") });

    test("views member list read-only without manager actions", async ({ page }) => {
      const membersResponse = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/organizations/current/members",
      );
      await page.goto("/org/members", { waitUntil: "domcontentloaded" });
      expect((await membersResponse).status()).toBe(200);

      await expect(page.getByRole("heading", { name: "Nhân sự", exact: true })).toBeVisible();
      const memberTable = page.getByRole("table", { name: "Danh sách nhân sự" });
      await expect(memberTable.getByText("e2e.org-manager@tickeasy.test")).toBeVisible();
      await expect(memberTable.getByText("e2e.event-manager@tickeasy.test")).toBeVisible();
      await expect(page.getByRole("button", { name: "Rời tổ chức" })).toBeVisible();
      await expect(page.getByRole("button", { name: "Mời nhân sự" })).toHaveCount(0);
      await expect(page.getByRole("heading", { name: "Lời mời đang chờ" })).toHaveCount(0);
    });
  });

  test.describe("checkin-staff workspace guard", () => {
    test.use({ storageState: path.join(AUTH_DIR, "checkin-staff.json") });

    test("blocks checkin-staff from web workspace with scanner app message", async ({ page }) => {
      const membershipResponse = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/memberships/current",
      );
      await page.goto("/org/members", { waitUntil: "domcontentloaded" });
      expect((await membershipResponse).status()).toBe(200);

      await expect(
        page.getByRole("heading", { name: "Nhân viên soát vé làm việc trên app soát vé" }),
      ).toBeVisible();
    });
  });

  test("disposable member accepts invitation, leaves organization, and handles mid-session removal", async ({
    page,
    baseURL,
    expectApiError,
  }) => {
    test.setTimeout(60_000);
    const env = loadE2eEnv();
    const resolvedBaseURL = baseURL ?? env.E2E_WEB_URL ?? "http://localhost:3000";
    const dbUrl = env.E2E_IDENTITY_DB_URL;
    test.skip(!dbUrl, "E2E_IDENTITY_DB_URL is required to read invitation token from outbox_events");

    const email = uniqueDisposableEmail("lifecycle");
    await createDisposableAccount(resolvedBaseURL, env, email, "E2E A5 Member");

    try {
      // 1. Invite as EVENT_MANAGER and accept via UI
      const firstInvite = await inviteViaManagerApi(resolvedBaseURL, email, "EVENT_MANAGER");
      const firstToken = readInvitationTokenFromOutbox(dbUrl, firstInvite.id);

      const meProbe = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/accounts/me",
      );
      await page.goto(`/login?returnUrl=${encodeURIComponent(`/invitations/${firstToken}`)}`, {
        waitUntil: "domcontentloaded",
      });
      await meProbe;
      expect((await submitLoginForm(page, email, DISPOSABLE_PASSWORD)).status()).toBe(200);

      await page.waitForURL(new RegExp(`/invitations/${firstToken}`));
      await expect(page.getByRole("button", { name: "Chấp nhận lời mời" })).toBeVisible();

      const acceptRes = page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === `/api/identity/invitations/${firstToken}/acceptance`,
      );
      await page.getByRole("button", { name: "Chấp nhận lời mời" }).click();
      expect((await acceptRes).status()).toBe(200);
      await expect(page.getByRole("heading", { name: "Đã chấp nhận lời mời" })).toBeVisible();

      // 2. Open /org/members as EVENT_MANAGER and leave organization cleanly
      const membersLoad1 = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/organizations/current/members",
      );
      await page.goto("/org/members", { waitUntil: "domcontentloaded" });
      expect((await membersLoad1).status()).toBe(200);

      // After leaving, membership refetch returns 404 ERR_NOT_FOUND so workspace shell shows removed state
      expectApiError("ERR_NOT_FOUND");
      await page.getByRole("button", { name: "Rời tổ chức" }).click();
      const leaveDialog = page.getByRole("alertdialog");
      const leaveRes = page.waitForResponse(
        (res) =>
          res.request().method() === "DELETE" &&
          new URL(res.url()).pathname === "/api/identity/memberships/current",
      );
      await leaveDialog.getByRole("button", { name: "Rời tổ chức" }).click();
      expect((await leaveRes).status()).toBe(200);
      await expect(
        page.getByRole("heading", { name: "Bạn không còn là thành viên của tổ chức" }),
      ).toBeVisible();

      // 3. Re-invite & re-join, then remove member mid-session ("Bị gỡ quyền giữa chừng")
      const secondInvite = await inviteViaManagerApi(resolvedBaseURL, email, "EVENT_MANAGER");
      const secondToken = readInvitationTokenFromOutbox(dbUrl, secondInvite.id);
      await page.goto(`/invitations/${secondToken}`, { waitUntil: "domcontentloaded" });
      const acceptRes2 = page.waitForResponse(
        (res) =>
          res.request().method() === "POST" &&
          new URL(res.url()).pathname === `/api/identity/invitations/${secondToken}/acceptance`,
      );
      await page.getByRole("button", { name: "Chấp nhận lời mời" }).click();
      expect((await acceptRes2).status()).toBe(200);

      const membersLoad2 = page.waitForResponse(
        (res) =>
          res.request().method() === "GET" &&
          new URL(res.url()).pathname === "/api/identity/organizations/current/members",
      );
      await page.goto("/org/members", { waitUntil: "domcontentloaded" });
      expect((await membersLoad2).status()).toBe(200);
      await expect(page.getByRole("heading", { name: "Nhân sự", exact: true })).toBeVisible();

      // Manager removes this member behind the scenes while they are on /org/members
      await removeMemberByEmailIfPresent(resolvedBaseURL, email);

      // On next action, Identity returns 403 ORG_NOT_MEMBER and workspace shell transitions to removed state
      expectApiError("ORG_NOT_MEMBER");
      expectApiError("ERR_NOT_FOUND");
      await page.getByRole("button", { name: "Rời tổ chức" }).click();
      const leaveDialog2 = page.getByRole("alertdialog");
      const rejectedLeaveRes = page.waitForResponse(
        (res) =>
          res.request().method() === "DELETE" &&
          new URL(res.url()).pathname === "/api/identity/memberships/current",
      );
      await leaveDialog2.getByRole("button", { name: "Rời tổ chức" }).click();
      expect((await rejectedLeaveRes).status()).toBe(403);
      await expect(
        page.getByRole("heading", { name: "Bạn không còn là thành viên của tổ chức" }),
      ).toBeVisible();
    } finally {
      await removeMemberByEmailIfPresent(resolvedBaseURL, email);
    }
  });
});
