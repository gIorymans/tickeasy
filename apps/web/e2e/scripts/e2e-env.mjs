/**
 * Shared helpers for E2E seed & cleanup scripts:
 * - Reading/writing `apps/web/e2e/.env.e2e`
 * - Strict dev-only PostgreSQL URL & email guards
 * - Executing `psql` safely
 * - Calling the Tickeasy API Gateway with flat ApiResponse handling
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const E2E_DIR = path.resolve(SCRIPT_DIR, "..");
export const ENV_E2E_PATH = path.join(E2E_DIR, ".env.e2e");

export const E2E_EMAIL_PATTERN = /^e2e\.[a-z0-9-]+@tickeasy\.test$/i;

const ALLOWED_DEV_DB_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "tickeasy-dev"]);
const ALLOWED_IDENTITY_DB_NAMES = new Set(["identity", "identity_dev", "tickeasy_identity_dev"]);
const FORBIDDEN_HOST_TOKENS = ["prod", "prd", "production", "rds.amazonaws.com", "amazonaws.com"];

/** Parses a simple KEY=VALUE .env file into a plain object. */
export function parseEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const raw = fs.readFileSync(filePath, "utf8");
  const result = {};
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

/** Loads `e2e/.env.e2e` merged with `process.env` (process.env wins when non-empty). */
export function loadE2eEnv() {
  const fromFile = parseEnvFile(ENV_E2E_PATH);
  const merged = { ...fromFile };
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && value !== "") {
      merged[key] = value;
    }
  }
  return merged;
}

function formatEnvValue(value) {
  const str = String(value ?? "");
  if (/[\s#"'`]/.test(str)) {
    return JSON.stringify(str);
  }
  return str;
}

/** Writes `e2e/.env.e2e` in a deterministic, readable layout while preserving extra keys. */
export function writeE2eEnvFile(values) {
  const orderedKeys = [
    ["# Target endpoints", ["E2E_GATEWAY_URL", "E2E_WEB_URL"]],
    ["# Dev OTP & Identity DB (dev-only)", ["E2E_OTP_CODE", "E2E_IDENTITY_DB_URL"]],
    [
      "# Fixed 5-role E2E accounts (isolated from qa.*)",
      [
        "E2E_BUYER_EMAIL",
        "E2E_BUYER_PASSWORD",
        "E2E_ORG_MANAGER_EMAIL",
        "E2E_ORG_MANAGER_PASSWORD",
        "E2E_EVENT_MANAGER_EMAIL",
        "E2E_EVENT_MANAGER_PASSWORD",
        "E2E_CHECKIN_STAFF_EMAIL",
        "E2E_CHECKIN_STAFF_PASSWORD",
        "E2E_ADMIN_EMAIL",
        "E2E_ADMIN_PASSWORD",
      ],
    ],
    ["# Seeded E2E organization", ["E2E_ORG_ID", "E2E_ORG_NAME"]],
  ];

  const written = new Set();
  const lines = [
    "# Auto-managed by `npm run e2e:seed-accounts` (gitignored).",
    "# NEVER commit this file or share credentials.",
    "",
  ];

  for (const [heading, keys] of orderedKeys) {
    lines.push(heading);
    for (const key of keys) {
      lines.push(`${key}=${formatEnvValue(values[key] ?? "")}`);
      written.add(key);
    }
    lines.push("");
  }

  const extras = Object.keys(values)
    .filter((key) => key.startsWith("E2E_") && !written.has(key))
    .sort();
  if (extras.length > 0) {
    lines.push("# Additional E2E variables");
    for (const key of extras) {
      lines.push(`${key}=${formatEnvValue(values[key] ?? "")}`);
    }
    lines.push("");
  }

  fs.mkdirSync(path.dirname(ENV_E2E_PATH), { recursive: true });
  fs.writeFileSync(ENV_E2E_PATH, lines.join("\n"), "utf8");
}

/**
 * Validates that a PostgreSQL connection URL is strictly a dev Identity DB.
 * Blocks production hosts, unknown hosts, and non-identity database names.
 */
export function assertSafeDevIdentityDbUrl(dbUrl) {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run E2E dev SQL when NODE_ENV=production.");
  }
  if (!dbUrl || !dbUrl.trim()) {
    throw new Error(
      "Missing E2E_IDENTITY_DB_URL. Set it in apps/web/e2e/.env.e2e or environment (e.g. postgresql://tickeasy:<password>@tickeasy-dev:5432/identity).",
    );
  }

  let parsed;
  try {
    parsed = new URL(dbUrl);
  } catch {
    throw new Error("Invalid E2E_IDENTITY_DB_URL format. Expected postgresql://user:pass@host:5432/identity");
  }

  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error(`Unsupported DB protocol "${parsed.protocol}". Expected postgresql://`);
  }

  const hostname = parsed.hostname.toLowerCase();
  const fullLower = dbUrl.toLowerCase();
  for (const token of FORBIDDEN_HOST_TOKENS) {
    if (hostname.includes(token) || fullLower.includes(`/${token}`)) {
      throw new Error(`SAFETY GUARD: Refusing to run E2E SQL against potentially non-dev host "${hostname}".`);
    }
  }
  if (!ALLOWED_DEV_DB_HOSTS.has(hostname)) {
    throw new Error(
      `SAFETY GUARD: Host "${hostname}" is not in the allowed dev DB host list (${[...ALLOWED_DEV_DB_HOSTS].join(", ")}).`,
    );
  }

  const dbName = parsed.pathname.replace(/^\/+/, "").toLowerCase();
  if (!ALLOWED_IDENTITY_DB_NAMES.has(dbName)) {
    throw new Error(
      `SAFETY GUARD: Database "${dbName}" is not an allowed dev Identity DB (${[...ALLOWED_IDENTITY_DB_NAMES].join(", ")}).`,
    );
  }
}

function runViaPythonPsycopg(dbUrl, args) {
  let sql = "";
  const vars = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "-v" && i + 1 < args.length) {
      const pair = args[++i];
      const eqIdx = pair.indexOf("=");
      if (eqIdx > 0) {
        vars[pair.slice(0, eqIdx)] = pair.slice(eqIdx + 1);
      }
    } else if (arg === "-f" && i + 1 < args.length) {
      sql = fs.readFileSync(args[++i], "utf8");
    } else if (arg === "-c" && i + 1 < args.length) {
      sql = args[++i];
    }
  }

  for (const [key, value] of Object.entries(vars)) {
    const escaped = `'${String(value).replace(/'/g, "''")}'`;
    sql = sql.replaceAll(`:'${key}'`, escaped);
  }

  const pyScript = [
    "import os, sys, psycopg",
    "db_url = os.environ['E2E_PG_URL']",
    "sql = os.environ['E2E_PG_SQL']",
    "with psycopg.connect(db_url, autocommit=True) as conn:",
    "  with conn.cursor() as cur:",
    "    cur.execute(sql)",
    "    if cur.description:",
    "      for row in cur.fetchall():",
    "        print('|'.join('' if v is None else str(v) for v in row))",
  ].join("\n");

  const pythonBins = [process.env.E2E_PYTHON_BIN, "python", "python3"].filter(Boolean);
  let lastError = null;
  for (const pyBin of pythonBins) {
    const res = spawnSync(pyBin, ["-c", pyScript], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, E2E_PG_URL: dbUrl, E2E_PG_SQL: sql },
    });
    if (res.error) {
      lastError = res.error;
      continue;
    }
    if (res.status !== 0) {
      const stderr = (res.stderr || "").trim();
      throw new Error(`python psycopg exited with code ${res.status}${stderr ? `: ${stderr}` : ""}`);
    }
    return (res.stdout || "").trim();
  }
  throw new Error(
    `Neither psql nor python+psycopg is available (${lastError ? lastError.message : "not found"}). Install psql or psycopg.`,
  );
}

/** Runs `psql` (falling back to python `psycopg` when `psql` is absent) against the validated dev Identity DB. */
export function runPsql(dbUrl, args) {
  assertSafeDevIdentityDbUrl(dbUrl);
  const psqlBin = process.env.E2E_PSQL_BIN || "psql";
  const result = spawnSync(psqlBin, [dbUrl, "-v", "ON_ERROR_STOP=1", ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.error) {
    if (result.error.code === "ENOENT") {
      return runViaPythonPsycopg(dbUrl, args);
    }
    throw result.error;
  }
  if (result.status !== 0) {
    const stderr = (result.stderr || "").trim();
    throw new Error(`psql exited with code ${result.status}${stderr ? `: ${stderr}` : ""}`);
  }
  return (result.stdout || "").trim();
}

export class GatewayApiError extends Error {
  constructor(message, { status, code, body }) {
    super(message);
    this.name = "GatewayApiError";
    this.status = status;
    this.code = code;
    this.body = body;
  }
}

/** Calls the API Gateway and unwraps the standard Tickeasy ApiResponse envelope. */
export async function gatewayRequest(gatewayUrl, endpointPath, options = {}) {
  const base = gatewayUrl.replace(/\/+$/, "");
  const cleanPath = endpointPath.startsWith("/") ? endpointPath : `/${endpointPath}`;
  const url = `${base}${cleanPath}`;

  const headers = { ...(options.headers ?? {}) };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let body = options.body;
  if (body !== undefined && !(body instanceof FormData) && typeof body !== "string") {
    headers["Content-Type"] = headers["Content-Type"] ?? "application/json";
    body = JSON.stringify(body);
  }

  const response = await fetch(url, {
    method: options.method ?? "GET",
    headers,
    body,
  });

  if (response.status === 204) {
    return null;
  }

  const text = await response.text();
  let json = null;
  if (text) {
    try {
      json = JSON.parse(text);
    } catch {
      json = { raw: text };
    }
  }

  if (!response.ok) {
    const code = json?.code ?? json?.error?.code ?? `HTTP_${response.status}`;
    const message = json?.message ?? json?.error?.message ?? `Request failed (${response.status} ${cleanPath})`;
    throw new GatewayApiError(message, { status: response.status, code, body: json });
  }

  if (json && typeof json === "object" && "data" in json) {
    return json.data;
  }
  return json;
}
