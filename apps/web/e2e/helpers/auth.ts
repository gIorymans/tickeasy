import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  expect,
  request,
  type APIRequestContext,
  type Page,
  type Response,
} from "@playwright/test";
import { refreshAuthStatesIfExpiring } from "../global-setup";

const ENV_E2E_PATH = path.resolve(__dirname, "..", ".env.e2e");

/** Loads `apps/web/e2e/.env.e2e` merged with non-empty `process.env` overrides. */
export function loadE2eEnv(): Record<string, string> {
  const merged: Record<string, string> = {};
  if (fs.existsSync(ENV_E2E_PATH)) {
    const raw = fs.readFileSync(ENV_E2E_PATH, "utf8");
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eqIndex = trimmed.indexOf("=");
      if (eqIndex <= 0) continue;
      const key = trimmed.slice(0, eqIndex).trim();
      let value = trimmed.slice(eqIndex + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      merged[key] = value;
    }
  }
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && value !== "") {
      merged[key] = value;
    }
  }
  return merged;
}

/**
 * Reads the latest email OTP for `email` from Identity's `outbox_events` table on the dev DB.
 * Uses `psql` if available in PATH, otherwise falls back to `python` with `psycopg`.
 */
export function readOtpFromOutbox(
  dbUrl: string,
  email: string,
  eventType = "EMAIL_OTP_REQUESTED",
): string {
  const escapedEmail = email.replace(/'/g, "''");
  const escapedEventType = eventType.replace(/'/g, "''");
  const sql =
    "SELECT payload->>'otp' " +
    "FROM outbox_events " +
    `WHERE event_type = '${escapedEventType}' ` +
    `  AND LOWER(aggregate_id) = LOWER('${escapedEmail}') ` +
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
        `Failed to query outbox_events via psql/python psycopg: ${pyRes.stderr || pyRes.error?.message || "unknown error"}`,
      );
    }
    output = pyRes.stdout ?? "";
  }

  const otp = output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find(Boolean);
  if (!otp) {
    throw new Error(`Could not find ${eventType} outbox row for ${email}`);
  }
  return otp;
}

/** Creates an APIRequestContext with required Identity BFF CSRF headers. */
export async function createBffContext(
  baseURL: string,
  storageStatePath?: string,
): Promise<APIRequestContext> {
  if (storageStatePath) {
    await refreshAuthStatesIfExpiring(baseURL, 420);
  }
  const origin = new URL(baseURL).origin;
  return request.newContext({
    baseURL,
    storageState: storageStatePath,
    extraHTTPHeaders: {
      Origin: origin,
      "X-Tickeasy-Client": "web",
      Accept: "application/json",
    },
  });
}

/**
 * Waits for client hydration on `/login`, fills credentials using strict accessible selectors,
 * submits the form, and resolves with the `POST /api/identity/sessions` response.
 */
export async function submitLoginForm(
  page: Page,
  email: string,
  password: string,
): Promise<Response> {
  await expect(page.getByRole("link", { name: "Đăng nhập" })).toBeVisible();
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Mật khẩu", { exact: true }).fill(password);

  const loginPromise = page.waitForResponse(
    (res) =>
      res.request().method() === "POST" &&
      new URL(res.url()).pathname === "/api/identity/sessions",
  );
  await page.getByRole("button", { name: "Đăng nhập", exact: true }).click();
  return loginPromise;
}
