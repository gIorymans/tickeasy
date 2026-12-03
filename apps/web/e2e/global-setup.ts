import fs from "node:fs";
import path from "node:path";
import { request, type FullConfig } from "@playwright/test";

export type E2eRole =
  | "buyer"
  | "org-manager"
  | "event-manager"
  | "checkin-staff"
  | "admin";

interface RoleAccountConfig {
  role: E2eRole;
  emailKey: string;
  passwordKey: string;
}

export const E2E_ROLES: readonly RoleAccountConfig[] = [
  { role: "buyer", emailKey: "E2E_BUYER_EMAIL", passwordKey: "E2E_BUYER_PASSWORD" },
  {
    role: "org-manager",
    emailKey: "E2E_ORG_MANAGER_EMAIL",
    passwordKey: "E2E_ORG_MANAGER_PASSWORD",
  },
  {
    role: "event-manager",
    emailKey: "E2E_EVENT_MANAGER_EMAIL",
    passwordKey: "E2E_EVENT_MANAGER_PASSWORD",
  },
  {
    role: "checkin-staff",
    emailKey: "E2E_CHECKIN_STAFF_EMAIL",
    passwordKey: "E2E_CHECKIN_STAFF_PASSWORD",
  },
  { role: "admin", emailKey: "E2E_ADMIN_EMAIL", passwordKey: "E2E_ADMIN_PASSWORD" },
] as const;

const E2E_DIR = __dirname;
const ENV_E2E_PATH = path.join(E2E_DIR, ".env.e2e");
export const AUTH_STATE_DIR = path.join(E2E_DIR, ".auth");

export function getAuthStatePath(role: E2eRole): string {
  return path.join(AUTH_STATE_DIR, `${role}.json`);
}

function parseEnvFile(filePath: string): Record<string, string> {
  if (!fs.existsSync(filePath)) return {};
  const raw = fs.readFileSync(filePath, "utf8");
  const result: Record<string, string> = {};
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
    result[key] = value;
  }
  return result;
}

function loadE2eEnv(): Record<string, string> {
  const merged = parseEnvFile(ENV_E2E_PATH);
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && value !== "") {
      merged[key] = value;
    }
  }
  return merged;
}

function resolveBaseUrl(config: FullConfig, env: Record<string, string>): string {
  const fromProject = config.projects[0]?.use?.baseURL;
  const raw =
    (typeof fromProject === "string" && fromProject.trim()) ||
    env.PLAYWRIGHT_BASE_URL ||
    env.E2E_WEB_URL ||
    "http://localhost:3000";
  return raw.replace(/\/+$/, "");
}

const DEFAULT_GLOBAL_SETUP_MIN_REMAINING_SECONDS = 600;
const DEFAULT_RUNTIME_MIN_REMAINING_SECONDS = 300;

interface StorageStateCookie {
  name?: string;
  value?: string;
  expires?: number;
}

interface StorageStateFile {
  cookies?: StorageStateCookie[];
}

function getSessionRemainingSeconds(storagePath: string): number | null {
  if (!fs.existsSync(storagePath)) return null;
  try {
    const parsed = JSON.parse(fs.readFileSync(storagePath, "utf8")) as StorageStateFile;
    const sessionCookie = parsed.cookies?.find((cookie) => cookie.name === "tickeasy_session");
    if (!sessionCookie?.value) return null;
    const parts = sessionCookie.value.split(".");
    if (parts.length >= 2) {
      const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as {
        exp?: unknown;
      };
      if (typeof payload.exp === "number") {
        return payload.exp - Math.floor(Date.now() / 1000);
      }
    }
    if (typeof sessionCookie.expires === "number" && sessionCookie.expires > 0) {
      return Math.floor(sessionCookie.expires - Date.now() / 1000);
    }
    return null;
  } catch {
    return null;
  }
}

async function ensureRoleSignedIn(
  baseURL: string,
  role: E2eRole,
  email: string,
  password: string,
  minRemainingSeconds = DEFAULT_GLOBAL_SETUP_MIN_REMAINING_SECONDS,
): Promise<void> {
  const storagePath = getAuthStatePath(role);
  const origin = new URL(baseURL).origin;
  const headers = {
    Origin: origin,
    "X-Tickeasy-Client": "web",
    Accept: "application/json",
  };

  // Reuse cached storageState only when its access token still has enough lifetime left.
  const remainingSeconds = getSessionRemainingSeconds(storagePath);
  if (remainingSeconds !== null && remainingSeconds >= minRemainingSeconds) {
    const cachedContext = await request.newContext({
      baseURL,
      storageState: storagePath,
      extraHTTPHeaders: headers,
    });
    try {
      const meRes = await cachedContext.get("/api/identity/accounts/me");
      if (meRes.ok()) {
        // Persist in case the BFF silently rotated cookies during the probe.
        await cachedContext.storageState({ path: storagePath });
        return;
      }
    } finally {
      await cachedContext.dispose();
    }
  }

  const apiContext = await request.newContext({
    baseURL,
    extraHTTPHeaders: headers,
  });

  try {
    const loginRes = await apiContext.post("/api/identity/sessions", {
      data: { email, password },
    });

    if (!loginRes.ok()) {
      const bodyText = await loginRes.text().catch(() => "");
      throw new Error(
        `[global-setup] Sign-in failed for role "${role}" (${email}): HTTP ${loginRes.status()} ${bodyText}`,
      );
    }

    const meRes = await apiContext.get("/api/identity/accounts/me");
    if (!meRes.ok()) {
      const bodyText = await meRes.text().catch(() => "");
      throw new Error(
        `[global-setup] Session verification (/api/identity/accounts/me) failed for role "${role}" (${email}): HTTP ${meRes.status()} ${bodyText}`,
      );
    }

    await apiContext.storageState({ path: storagePath });
  } finally {
    await apiContext.dispose();
  }
}

let pendingRefresh: Promise<void> | null = null;

/**
 * Re-signs in any E2E role whose cached `tickeasy_session` JWT has less than `minRemainingSeconds`
 * left, so long full-suite runs (>15m JWT TTL) never fail mid-run with 401 AUTH_SESSION_EXPIRED.
 */
export async function refreshAuthStatesIfExpiring(
  baseURL: string,
  minRemainingSeconds = DEFAULT_RUNTIME_MIN_REMAINING_SECONDS,
): Promise<void> {
  if (!fs.existsSync(ENV_E2E_PATH)) return;
  const expiringRoles = E2E_ROLES.filter(({ role }) => {
    const remaining = getSessionRemainingSeconds(getAuthStatePath(role));
    return remaining === null || remaining < minRemainingSeconds;
  });
  if (expiringRoles.length === 0) return;

  if (!pendingRefresh) {
    pendingRefresh = (async () => {
      const env = loadE2eEnv();
      const normalizedBaseUrl = baseURL.replace(/\/+$/, "");
      fs.mkdirSync(AUTH_STATE_DIR, { recursive: true });
      await Promise.all(
        expiringRoles.map(({ role, emailKey, passwordKey }) => {
          const email = env[emailKey]?.trim();
          const password = env[passwordKey];
          if (!email || !password) return Promise.resolve();
          return ensureRoleSignedIn(normalizedBaseUrl, role, email, password, minRemainingSeconds);
        }),
      );
    })().finally(() => {
      pendingRefresh = null;
    });
  }
  await pendingRefresh;
}

export default async function globalSetup(config: FullConfig): Promise<void> {
  const env = loadE2eEnv();
  const baseURL = resolveBaseUrl(config, env);

  fs.mkdirSync(AUTH_STATE_DIR, { recursive: true });

  await Promise.all(
    E2E_ROLES.map(({ role, emailKey, passwordKey }) => {
      const email = env[emailKey]?.trim();
      const password = env[passwordKey];
      if (!email || !password) {
        throw new Error(
          `[global-setup] Missing ${emailKey} or ${passwordKey} in apps/web/e2e/.env.e2e. ` +
            "Run `npm run e2e:seed-accounts` first.",
        );
      }
      return ensureRoleSignedIn(baseURL, role, email, password);
    }),
  );
}
