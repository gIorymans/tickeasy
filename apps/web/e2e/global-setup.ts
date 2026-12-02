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

async function ensureRoleSignedIn(
  baseURL: string,
  role: E2eRole,
  email: string,
  password: string,
): Promise<void> {
  const storagePath = getAuthStatePath(role);
  const origin = new URL(baseURL).origin;
  const headers = {
    Origin: origin,
    "X-Tickeasy-Client": "web",
    Accept: "application/json",
  };

  // Reuse cached storageState when its session is still valid on the real Identity BFF.
  if (fs.existsSync(storagePath)) {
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
