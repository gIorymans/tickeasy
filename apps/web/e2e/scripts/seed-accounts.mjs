#!/usr/bin/env node
/**
 * Idempotent E2E 5-role account seeder for Tickeasy dev environment.
 *
 * Roles seeded (isolated from qa.* accounts):
 *   1. buyer          (e2e.buyer@tickeasy.test)
 *   2. org-manager    (e2e.org-manager@tickeasy.test)  -> approved E2E organization owner
 *   3. event-manager  (e2e.event-manager@tickeasy.test) -> EVENT_MANAGER in E2E org
 *   4. checkin-staff  (e2e.checkin-staff@tickeasy.test) -> CHECKIN_STAFF in E2E org
 *   5. admin          (e2e.admin@tickeasy.test)        -> PLATFORM_ADMIN via dev-only SQL (D-01)
 *
 * Reads existing values from `apps/web/e2e/.env.e2e` if present; otherwise generates
 * strong passwords and writes/updates `apps/web/e2e/.env.e2e` with all 5 accounts + orgId.
 */
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  E2E_EMAIL_PATTERN,
  ENV_E2E_PATH,
  GatewayApiError,
  assertSafeDevIdentityDbUrl,
  gatewayRequest,
  loadE2eEnv,
  runPsql,
  writeE2eEnvFile,
} from "./e2e-env.mjs";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const GRANT_ADMIN_SQL_PATH = path.join(SCRIPT_DIR, "grant-platform-admin.sql");

// Valid 1x1 transparent PNG used for ID card uploads during organizer application.
const MINIMAL_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2dIAAAAASUVORK5CYII=",
  "base64",
);

const FIXED_ROLES = [
  {
    key: "buyer",
    emailEnv: "E2E_BUYER_EMAIL",
    passwordEnv: "E2E_BUYER_PASSWORD",
    defaultEmail: "e2e.buyer@tickeasy.test",
    fullName: "E2E Buyer",
  },
  {
    key: "org-manager",
    emailEnv: "E2E_ORG_MANAGER_EMAIL",
    passwordEnv: "E2E_ORG_MANAGER_PASSWORD",
    defaultEmail: "e2e.org-manager@tickeasy.test",
    fullName: "E2E Org Manager",
  },
  {
    key: "event-manager",
    emailEnv: "E2E_EVENT_MANAGER_EMAIL",
    passwordEnv: "E2E_EVENT_MANAGER_PASSWORD",
    defaultEmail: "e2e.event-manager@tickeasy.test",
    fullName: "E2E Event Manager",
    orgRoleCode: "EVENT_MANAGER",
  },
  {
    key: "checkin-staff",
    emailEnv: "E2E_CHECKIN_STAFF_EMAIL",
    passwordEnv: "E2E_CHECKIN_STAFF_PASSWORD",
    defaultEmail: "e2e.checkin-staff@tickeasy.test",
    fullName: "E2E Checkin Staff",
    orgRoleCode: "CHECKIN_STAFF",
  },
  {
    key: "admin",
    emailEnv: "E2E_ADMIN_EMAIL",
    passwordEnv: "E2E_ADMIN_PASSWORD",
    defaultEmail: "e2e.admin@tickeasy.test",
    fullName: "E2E Platform Admin",
  },
];

function generateStrongPassword() {
  return `E2e#${crypto.randomBytes(8).toString("hex")}!9a`;
}

function printHelp() {
  console.log(`Usage: npm run e2e:seed-accounts [-- --help]

Idempotently seeds the 5 fixed E2E accounts (buyer, org-manager, event-manager,
checkin-staff, admin) and the fixed E2E organization on the dev environment.

Requirements:
  - API Gateway running (default E2E_GATEWAY_URL=http://localhost:8080)
  - services/identity running with IDENTITY_OTP_FIXED_CODE set (matching E2E_OTP_CODE)
  - E2E_IDENTITY_DB_URL pointing to dev PostgreSQL 'identity' DB + 'psql' in PATH
    (used only for granting PLATFORM_ADMIN per D-01 and reading invitation tokens)

Outputs / updates:
  - ${ENV_E2E_PATH} (gitignored)`);
}

function prepareConfig() {
  const env = loadE2eEnv();
  const config = {
    ...env,
    E2E_GATEWAY_URL: env.E2E_GATEWAY_URL || "http://localhost:8080",
    E2E_WEB_URL: env.E2E_WEB_URL || "http://localhost:3000",
    E2E_OTP_CODE: env.E2E_OTP_CODE || env.IDENTITY_OTP_FIXED_CODE || "",
    E2E_IDENTITY_DB_URL: env.E2E_IDENTITY_DB_URL || "",
    E2E_ORG_ID: env.E2E_ORG_ID || "",
    E2E_ORG_NAME: env.E2E_ORG_NAME || "E2E Tickeasy Org",
  };

  let generatedAny = false;
  for (const role of FIXED_ROLES) {
    if (!config[role.emailEnv]) {
      config[role.emailEnv] = role.defaultEmail;
      generatedAny = true;
    }
    if (!E2E_EMAIL_PATTERN.test(config[role.emailEnv])) {
      throw new Error(
        `Invalid ${role.emailEnv}="${config[role.emailEnv]}". Must match ${E2E_EMAIL_PATTERN} to stay isolated from qa.* and real accounts.`,
      );
    }
    if (!config[role.passwordEnv]) {
      config[role.passwordEnv] = generateStrongPassword();
      generatedAny = true;
    }
  }

  // Persist early so retries after partial failure keep the exact same generated passwords.
  if (generatedAny) {
    writeE2eEnvFile(config);
    console.log(`[seed] Initialized/updated credentials in ${ENV_E2E_PATH}`);
  }

  return config;
}

async function signIn(gatewayUrl, email, password) {
  return gatewayRequest(gatewayUrl, "/api/v1/sessions", {
    method: "POST",
    body: { email, password },
  });
}

function readOtpFromOutbox(dbUrl, email) {
  const sql =
    "SELECT payload->>'otp' " +
    "FROM outbox_events " +
    "WHERE event_type = 'EMAIL_OTP_REQUESTED' " +
    "  AND LOWER(aggregate_id) = LOWER(:'target_email') " +
    "ORDER BY created_at DESC LIMIT 1;";

  const output = runPsql(dbUrl, ["-t", "-A", "-v", `target_email=${email}`, "-c", sql]);
  const otp = output.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
  if (!otp) {
    throw new Error(
      `Could not find EMAIL_OTP_REQUESTED outbox row for "${email}" in dev identity DB.`,
    );
  }
  return otp;
}

async function ensureAccountAndSignIn(gatewayUrl, otpCode, dbUrl, { email, password, fullName }) {
  try {
    const session = await signIn(gatewayUrl, email, password);
    return { session, status: "existing" };
  } catch (err) {
    if (!(err instanceof GatewayApiError) || (err.status !== 401 && err.status !== 403 && err.status !== 404)) {
      throw err;
    }
  }

  if (!otpCode && !dbUrl) {
    throw new Error(
      `Account "${email}" does not exist (or is not verified) and both E2E_OTP_CODE and E2E_IDENTITY_DB_URL are empty. ` +
        `Set E2E_OTP_CODE (matching IDENTITY_OTP_FIXED_CODE) or E2E_IDENTITY_DB_URL in apps/web/e2e/.env.e2e.`,
    );
  }

  let registered = false;
  try {
    await gatewayRequest(gatewayUrl, "/api/v1/registrations", {
      method: "POST",
      body: {
        fullName,
        displayName: fullName,
        email,
        password,
        termsAccepted: true,
        termsVersion: "v1.0",
      },
    });
    registered = true;
  } catch (err) {
    if (err instanceof GatewayApiError && (err.code === "AUTH_EMAIL_ALREADY_EXISTS" || err.status === 409)) {
      // Account may exist in unverified state — try resending OTP; if already verified with a different password, fail clearly.
      try {
        await gatewayRequest(gatewayUrl, "/api/v1/email-verifications", {
          method: "POST",
          body: { email, purpose: "REGISTRATION" },
        });
      } catch (resendErr) {
        throw new Error(
          `Account "${email}" already exists in Identity DB, but login failed with the password in apps/web/e2e/.env.e2e ` +
            `and OTP resend failed (${resendErr instanceof Error ? resendErr.message : String(resendErr)}). ` +
            `Update the password in apps/web/e2e/.env.e2e to match the existing dev DB or reset the dev DB.`,
        );
      }
    } else {
      throw err;
    }
  }

  const resolvedOtp = otpCode || readOtpFromOutbox(dbUrl, email);
  await gatewayRequest(gatewayUrl, "/api/v1/email-verifications/confirm", {
    method: "POST",
    body: { email, otp: resolvedOtp },
  });

  const session = await signIn(gatewayUrl, email, password);
  return { session, status: registered ? "created" : "verified" };
}

async function ensurePlatformAdmin(gatewayUrl, dbUrl, adminEmail, adminPassword, adminSession) {
  const roles = adminSession?.account?.roles ?? [];
  if (roles.includes("PLATFORM_ADMIN")) {
    return { session: adminSession, granted: false };
  }

  assertSafeDevIdentityDbUrl(dbUrl);
  runPsql(dbUrl, ["-v", `admin_email=${adminEmail}`, "-f", GRANT_ADMIN_SQL_PATH]);

  const refreshed = await signIn(gatewayUrl, adminEmail, adminPassword);
  const refreshedRoles = refreshed?.account?.roles ?? [];
  if (!refreshedRoles.includes("PLATFORM_ADMIN")) {
    throw new Error(`Failed to verify PLATFORM_ADMIN role for ${adminEmail} after SQL grant.`);
  }
  return { session: refreshed, granted: true };
}

async function getCurrentMembershipOrNull(gatewayUrl, token) {
  try {
    return await gatewayRequest(gatewayUrl, "/api/v1/memberships/current", { token });
  } catch (err) {
    if (err instanceof GatewayApiError && (err.status === 404 || err.code === "ORG_NOT_MEMBER")) {
      return null;
    }
    throw err;
  }
}

async function uploadApplicationDoc(gatewayUrl, token, documentType) {
  const form = new FormData();
  form.append("file", new Blob([MINIMAL_PNG_BUFFER], { type: "image/png" }), `${documentType.toLowerCase()}.png`);
  form.append("documentType", documentType);
  return gatewayRequest(gatewayUrl, "/api/v1/organizer-applications/documents", {
    method: "POST",
    token,
    body: form,
  });
}

async function ensureApprovedOrganization(gatewayUrl, orgManagerEmail, orgManagerPassword, orgManagerSession, adminToken, orgName) {
  let token = orgManagerSession.accessToken;
  const existingMembership = await getCurrentMembershipOrNull(gatewayUrl, token);
  if (existingMembership?.organizationId && existingMembership.organizationStatus === "ACTIVE") {
    return {
      orgId: existingMembership.organizationId,
      orgName: existingMembership.organizationName || orgName,
      orgManagerToken: token,
      status: "existing",
    };
  }

  let application = null;
  try {
    application = await gatewayRequest(gatewayUrl, "/api/v1/organizer-applications/current", { token });
  } catch (err) {
    if (!(err instanceof GatewayApiError) || err.status !== 404) {
      throw err;
    }
  }

  if (!application || application.verificationStatus === "REJECTED" || application.verificationStatus === "EXPIRED") {
    application = await gatewayRequest(gatewayUrl, "/api/v1/organizer-applications", {
      method: "POST",
      token,
      body: {},
    });
  }

  if (application.verificationStatus === "DRAFT" || application.verificationStatus === "NEED_INFO") {
    await uploadApplicationDoc(gatewayUrl, token, "ID_CARD_FRONT");
    await uploadApplicationDoc(gatewayUrl, token, "ID_CARD_BACK");

    const contract = await gatewayRequest(gatewayUrl, "/api/v1/organizer-contracts/current", { token });
    const contractVersion = contract?.version || "v1.0";

    await gatewayRequest(gatewayUrl, "/api/v1/organizer-applications/current", {
      method: "PUT",
      token,
      body: {
        displayName: orgName,
        orgType: "INDIVIDUAL",
        description: "Dedicated E2E verification organization",
        legalName: "E2E Tickeasy Organizer",
        taxCode: "0199999901",
        address: "123 E2E Test Street, District 1",
        cityCode: "HCM",
        legalRepresentativeName: "E2E Org Manager",
        idCardNumber: "079200001234",
        bankCode: "VCB",
        bankName: "Vietcombank",
        bankAccountNo: "1029384756",
        bankAccountHolder: "E2E TICKEASY ORGANIZER",
        contactEmail: orgManagerEmail,
        contactPhone: "0909000123",
      },
    });

    application = await gatewayRequest(gatewayUrl, "/api/v1/organizer-applications/current/submit", {
      method: "POST",
      token,
      body: {
        contractVersion,
        contractAccepted: true,
      },
    });
  }

  if (application.verificationStatus === "PENDING") {
    await gatewayRequest(gatewayUrl, `/api/v1/admin/organizer-applications/${encodeURIComponent(application.id)}/claim`, {
      method: "POST",
      token: adminToken,
    });
  }

  if (application.verificationStatus === "PENDING" || application.verificationStatus === "REVIEWING") {
    await gatewayRequest(gatewayUrl, `/api/v1/admin/organizer-applications/${encodeURIComponent(application.id)}/approve`, {
      method: "POST",
      token: adminToken,
    });
  }

  // Re-login org-manager so JWT claims reflect the newly activated organization.
  const refreshed = await signIn(gatewayUrl, orgManagerEmail, orgManagerPassword);
  token = refreshed.accessToken;
  const membership = await getCurrentMembershipOrNull(gatewayUrl, token);
  if (!membership?.organizationId) {
    throw new Error(`Organization approval succeeded but ${orgManagerEmail} has no active membership.`);
  }

  return {
    orgId: membership.organizationId,
    orgName: membership.organizationName || orgName,
    orgManagerToken: token,
    status: "created",
  };
}

function readInvitationTokenFromOutbox(dbUrl, invitationId) {
  const sql =
    "SELECT payload->>'invitationUrl' " +
    "FROM outbox_events " +
    "WHERE aggregate_type = 'ORGANIZATION_INVITATION' " +
    "  AND aggregate_id = :'invitation_id' " +
    "  AND event_type = 'ORGANIZATION_INVITATION_SENT' " +
    "ORDER BY created_at DESC LIMIT 1;";

  const output = runPsql(dbUrl, ["-t", "-A", "-v", `invitation_id=${invitationId}`, "-c", sql]);
  const url = output.split(/\r?\n/).map((line) => line.trim()).find(Boolean);
  if (!url) {
    throw new Error(
      `Could not find ORGANIZATION_INVITATION_SENT outbox row for invitationId=${invitationId} in dev identity DB.`,
    );
  }
  const match = /\/invitations\/([^/?#]+)$/.exec(url);
  if (!match) {
    throw new Error(`Unexpected invitationUrl format in outbox_events: "${url}"`);
  }
  return match[1];
}

async function ensureOrgMember({
  gatewayUrl,
  dbUrl,
  orgId,
  orgManagerToken,
  memberEmail,
  memberPassword,
  memberSession,
  roleCode,
}) {
  const existing = await getCurrentMembershipOrNull(gatewayUrl, memberSession.accessToken);
  if (existing?.organizationId === orgId && existing.roleCode === roleCode) {
    return { status: "existing" };
  }

  const pendingPage = await gatewayRequest(
    gatewayUrl,
    "/api/v1/organizations/current/invitations?status=PENDING&page=0&size=100",
    { token: orgManagerToken },
  );
  const pendingList = pendingPage?.content ?? [];
  let invitation = pendingList.find((item) => item.email?.toLowerCase() === memberEmail.toLowerCase());

  if (!invitation) {
    invitation = await gatewayRequest(gatewayUrl, "/api/v1/organizations/current/invitations", {
      method: "POST",
      token: orgManagerToken,
      body: { email: memberEmail, roleCode },
    });
  }

  const invitationToken = readInvitationTokenFromOutbox(dbUrl, invitation.id);
  await gatewayRequest(gatewayUrl, `/api/v1/invitations/${encodeURIComponent(invitationToken)}/acceptance`, {
    method: "POST",
    token: memberSession.accessToken,
  });

  const refreshed = await signIn(gatewayUrl, memberEmail, memberPassword);
  const membership = await getCurrentMembershipOrNull(gatewayUrl, refreshed.accessToken);
  if (membership?.organizationId !== orgId || membership.roleCode !== roleCode) {
    throw new Error(
      `Expected ${memberEmail} to join org ${orgId} as ${roleCode}, got ${JSON.stringify(membership)}`,
    );
  }

  return { status: "joined" };
}

async function main() {
  if (process.argv.includes("--help") || process.argv.includes("-h")) {
    printHelp();
    return;
  }

  const config = prepareConfig();
  const gatewayUrl = config.E2E_GATEWAY_URL;
  const otpCode = config.E2E_OTP_CODE;
  const dbUrl = config.E2E_IDENTITY_DB_URL;

  console.log(`[seed] Target Gateway: ${gatewayUrl}`);

  const sessions = {};
  for (const role of FIXED_ROLES) {
    const email = config[role.emailEnv];
    const password = config[role.passwordEnv];
    const result = await ensureAccountAndSignIn(gatewayUrl, otpCode, dbUrl, {
      email,
      password,
      fullName: role.fullName,
    });
    sessions[role.key] = result.session;
    console.log(`[seed] ${role.key.padEnd(14)} ${email} -> ${result.status}`);
  }

  const adminResult = await ensurePlatformAdmin(
    gatewayUrl,
    dbUrl,
    config.E2E_ADMIN_EMAIL,
    config.E2E_ADMIN_PASSWORD,
    sessions.admin,
  );
  sessions.admin = adminResult.session;
  console.log(
    `[seed] admin role     PLATFORM_ADMIN -> ${adminResult.granted ? "granted via dev SQL" : "already assigned"}`,
  );

  const orgResult = await ensureApprovedOrganization(
    gatewayUrl,
    config.E2E_ORG_MANAGER_EMAIL,
    config.E2E_ORG_MANAGER_PASSWORD,
    sessions["org-manager"],
    sessions.admin.accessToken,
    config.E2E_ORG_NAME,
  );
  console.log(`[seed] organization   ${orgResult.orgName} (${orgResult.orgId}) -> ${orgResult.status}`);

  for (const role of FIXED_ROLES.filter((r) => r.orgRoleCode)) {
    const memberResult = await ensureOrgMember({
      gatewayUrl,
      dbUrl,
      orgId: orgResult.orgId,
      orgManagerToken: orgResult.orgManagerToken,
      memberEmail: config[role.emailEnv],
      memberPassword: config[role.passwordEnv],
      memberSession: sessions[role.key],
      roleCode: role.orgRoleCode,
    });
    console.log(`[seed] org member     ${role.key.padEnd(14)} (${role.orgRoleCode}) -> ${memberResult.status}`);
  }

  config.E2E_ORG_ID = orgResult.orgId;
  config.E2E_ORG_NAME = orgResult.orgName;
  writeE2eEnvFile(config);

  console.log(`[seed] Done. Updated ${ENV_E2E_PATH} with 5 roles + E2E_ORG_ID=${orgResult.orgId}`);
}

main().catch((err) => {
  console.error(`[seed] FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
