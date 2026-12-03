import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { loadE2eEnv } from "./auth";

const ALLOWED_DEV_DB_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "tickeasy-dev"]);
const ALLOWED_ANALYTICS_DB_NAMES = new Set([
  "analytics",
  "analytics_dev",
  "tickeasy_analytics_dev",
]);
const FORBIDDEN_HOST_TOKENS = ["prod", "prd", "production", "rds.amazonaws.com", "amazonaws.com"];

/**
 * Resolves the dev Analytics PostgreSQL URL from `E2E_ANALYTICS_DB_URL` or by swapping
 * the database name of `E2E_IDENTITY_DB_URL` to `analytics`, enforcing strict dev-only guards.
 */
export function resolveDevAnalyticsDbUrl(env = loadE2eEnv()): string {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run E2E analytics SQL when NODE_ENV=production.");
  }

  let rawUrl = env.E2E_ANALYTICS_DB_URL?.trim();
  if (!rawUrl && env.E2E_IDENTITY_DB_URL?.trim()) {
    const parsedIdentity = new URL(env.E2E_IDENTITY_DB_URL.trim());
    parsedIdentity.pathname = "/analytics";
    rawUrl = parsedIdentity.toString();
  }

  if (!rawUrl) {
    throw new Error(
      "Missing E2E_ANALYTICS_DB_URL (or E2E_IDENTITY_DB_URL) in apps/web/e2e/.env.e2e.",
    );
  }

  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "postgresql:" && parsed.protocol !== "postgres:") {
    throw new Error(`Unsupported DB protocol "${parsed.protocol}". Expected postgresql://`);
  }

  const hostname = parsed.hostname.toLowerCase();
  const fullLower = rawUrl.toLowerCase();
  for (const token of FORBIDDEN_HOST_TOKENS) {
    if (hostname.includes(token) || fullLower.includes(`/${token}`)) {
      throw new Error(
        `SAFETY GUARD: Refusing to run E2E analytics SQL against potentially non-dev host "${hostname}".`,
      );
    }
  }
  if (!ALLOWED_DEV_DB_HOSTS.has(hostname)) {
    throw new Error(
      `SAFETY GUARD: Host "${hostname}" is not in allowed dev hosts (${[...ALLOWED_DEV_DB_HOSTS].join(", ")}).`,
    );
  }

  const dbName = parsed.pathname.replace(/^\/+/, "").toLowerCase();
  if (!ALLOWED_ANALYTICS_DB_NAMES.has(dbName)) {
    throw new Error(
      `SAFETY GUARD: Database "${dbName}" is not an allowed dev Analytics DB (${[...ALLOWED_ANALYTICS_DB_NAMES].join(", ")}).`,
    );
  }

  return rawUrl;
}

function runAnalyticsSql(dbUrl: string, sql: string): string {
  const psqlBin = process.env.E2E_PSQL_BIN || "psql";
  const psqlRes = spawnSync(psqlBin, [dbUrl, "-v", "ON_ERROR_STOP=1", "-t", "-A", "-c", sql], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });

  if (!psqlRes.error && psqlRes.status === 0) {
    return (psqlRes.stdout ?? "").trim();
  }

  if (psqlRes.error && (psqlRes.error as NodeJS.ErrnoException).code !== "ENOENT") {
    throw psqlRes.error;
  }

  if (!psqlRes.error && psqlRes.status !== 0) {
    throw new Error(`psql exited with code ${psqlRes.status}: ${(psqlRes.stderr ?? "").trim()}`);
  }

  const pyScript = [
    "import os, psycopg",
    "with psycopg.connect(os.environ['E2E_PG_URL'], autocommit=True) as conn:",
    "  with conn.cursor() as cur:",
    "    cur.execute(os.environ['E2E_PG_SQL'])",
    "    if cur.description:",
    "      for row in cur.fetchall():",
    "        print('|'.join('' if v is None else str(v) for v in row))",
  ].join("\n");

  const pyRes = spawnSync("python", ["-c", pyScript], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, E2E_PG_URL: dbUrl, E2E_PG_SQL: sql },
  });

  if (pyRes.error || pyRes.status !== 0) {
    throw new Error(
      `Failed to run analytics SQL via psql/python psycopg: ${pyRes.stderr || pyRes.error?.message || "unknown error"}`,
    );
  }
  return (pyRes.stdout ?? "").trim();
}

function sqlLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export interface SeededE2eSettlement {
  settlementId: string;
  settlementNumber: string;
  eventId: string;
  orgId: string;
  eventNameVi: string;
  eventNameEn: string;
  organizerName: string;
  grossAmount: number;
  orgNetAmount: number;
}

/**
 * Inserts a fresh `e2e-*` settlement (status = CALCULATED) and two `TICKET_SALE` lines
 * into the dev `analytics` DB so C5 / C8 can verify live settlement workflows end-to-end.
 */
export function seedE2eSettlement(options?: {
  label?: string;
  eventId?: string;
  status?: "CALCULATED" | "ON_HOLD" | "APPROVED" | "PARTIALLY_PAID" | "PAID" | "CANCELLED";
  orgId?: string;
  organizerName?: string;
  grossAmount?: number;
  platformFeeAmount?: number;
  gatewayFeeAmount?: number;
}): SeededE2eSettlement {
  const env = loadE2eEnv();
  const dbUrl = resolveDevAnalyticsDbUrl(env);

  const now = Date.now();
  const suffix = `${now.toString(36).slice(-6)}${crypto.randomBytes(2).toString("hex")}`.toUpperCase();
  const label = options?.label ?? `e2e-${now}-settlement`;
  const settlementId = crypto.randomUUID();
  const eventId = options?.eventId ?? crypto.randomUUID();
  const orgId = options?.orgId ?? env.E2E_ORG_ID ?? crypto.randomUUID();
  const organizerName = options?.organizerName ?? env.E2E_ORG_NAME ?? "E2E Tickeasy Org";
  const settlementNumber = `STL-E2E-${suffix}`;
  const eventNameVi = `${label} — Đêm nhạc thử nghiệm`;
  const eventNameEn = `${label} — E2E Concert`;
  const status = options?.status ?? "CALCULATED";

  const grossAmount = options?.grossAmount ?? 10_000_000;
  const platformFeeAmount = options?.platformFeeAmount ?? 500_000;
  const gatewayFeeAmount = options?.gatewayFeeAmount ?? 150_000;
  const orgNetAmount = grossAmount - platformFeeAmount - gatewayFeeAmount;

  const vipLineId = crypto.randomUUID();
  const gaLineId = crypto.randomUUID();
  const sessionId = crypto.randomUUID();
  const vipClassId = crypto.randomUUID();
  const gaClassId = crypto.randomUUID();

  const sql = `
    BEGIN;
    INSERT INTO settlements (
      id, event_id, org_id, settlement_number,
      event_name_vi, event_name_en, organizer_name,
      status, currency,
      gross_amount, discount_amount, organizer_discount_amount,
      platform_discount_amount, platform_subsidy_amount,
      platform_fee_amount, gateway_fee_amount, refunded_amount,
      organizer_receivable_amount, organizer_liability_amount,
      org_net_amount, debt_amount,
      calculated_at, payout_due_at, created_at, version
    ) VALUES (
      ${sqlLiteral(settlementId)}::uuid,
      ${sqlLiteral(eventId)}::uuid,
      ${sqlLiteral(orgId)}::uuid,
      ${sqlLiteral(settlementNumber)},
      ${sqlLiteral(eventNameVi)},
      ${sqlLiteral(eventNameEn)},
      ${sqlLiteral(organizerName)},
      ${sqlLiteral(status)},
      'VND',
      ${grossAmount}, 0, 0,
      0, 0,
      ${platformFeeAmount}, ${gatewayFeeAmount}, 0,
      ${orgNetAmount}, 0,
      ${orgNetAmount}, 0,
      NOW() - INTERVAL '3 days',
      NOW() + INTERVAL '12 days',
      NOW() - INTERVAL '3 days',
      0
    );

    INSERT INTO settlement_lines (
      id, settlement_id, item_type, session_id, ticket_class_id,
      session_name, session_start_at, ticket_class_name,
      quantity, unit_price, amount, currency, description
    ) VALUES
      (
        ${sqlLiteral(vipLineId)}::uuid,
        ${sqlLiteral(settlementId)}::uuid,
        'TICKET_SALE',
        ${sqlLiteral(sessionId)}::uuid,
        ${sqlLiteral(vipClassId)}::uuid,
        'Đêm 1',
        NOW() - INTERVAL '4 days',
        'VIP',
        2, 3000000, 6000000, 'VND', 'E2E VIP tickets'
      ),
      (
        ${sqlLiteral(gaLineId)}::uuid,
        ${sqlLiteral(settlementId)}::uuid,
        'TICKET_SALE',
        ${sqlLiteral(sessionId)}::uuid,
        ${sqlLiteral(gaClassId)}::uuid,
        'Đêm 1',
        NOW() - INTERVAL '4 days',
        'GA Standard',
        4, 1000000, 4000000, 'VND', 'E2E GA tickets'
      );
    COMMIT;
  `;

  runAnalyticsSql(dbUrl, sql);

  return {
    settlementId,
    settlementNumber,
    eventId,
    orgId,
    eventNameVi,
    eventNameEn,
    organizerName,
    grossAmount,
    orgNetAmount,
  };
}

export interface SeededE2eDebt extends SeededE2eSettlement {
  debtId: string;
  debtAmount: number;
  reason: "EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION" | "BUYER_CANCELLATION_FEE_SHORTFALL";
  note: string;
}

/**
 * Inserts a fresh `e2e-*` settlement + `organizer_debts` row (status = UNPAID) into the dev
 * `analytics` DB so C6 can verify live admin debt recording, verification, and rejection flows.
 * Cleaned up via `cleanupE2eSettlement(seeded.settlementId)`.
 */
export function seedE2eDebt(options?: {
  label?: string;
  orgId?: string;
  organizerName?: string;
  debtAmount?: number;
  reason?: "EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION" | "BUYER_CANCELLATION_FEE_SHORTFALL";
  note?: string;
}): SeededE2eDebt {
  const debtAmount = options?.debtAmount ?? 1_500_000;
  const reason = options?.reason ?? "EVENT_CANCELLED_GATEWAY_FEE_COMPENSATION";
  const label = options?.label ?? `e2e-${Date.now()}-debt`;
  const note =
    options?.note ?? `${label} — Đền bù phí cổng thanh toán do sự kiện hủy (dữ liệu E2E)`;

  const settlement = seedE2eSettlement({
    label,
    orgId: options?.orgId,
    organizerName: options?.organizerName,
    status: "CANCELLED",
  });

  const env = loadE2eEnv();
  const dbUrl = resolveDevAnalyticsDbUrl(env);
  const debtId = crypto.randomUUID();

  const sql = `
    BEGIN;
    UPDATE settlements
    SET debt_amount = ${debtAmount}, org_net_amount = 0
    WHERE id = ${sqlLiteral(settlement.settlementId)}::uuid;

    INSERT INTO organizer_debts (
      id, settlement_id, org_id, event_id,
      amount, currency, reason, status,
      created_at, settled_at, note
    ) VALUES (
      ${sqlLiteral(debtId)}::uuid,
      ${sqlLiteral(settlement.settlementId)}::uuid,
      ${sqlLiteral(settlement.orgId)}::uuid,
      ${sqlLiteral(settlement.eventId)}::uuid,
      ${debtAmount},
      'VND',
      ${sqlLiteral(reason)},
      'UNPAID',
      NOW() - INTERVAL '2 days',
      NULL,
      ${sqlLiteral(note)}
    );
    COMMIT;
  `;

  runAnalyticsSql(dbUrl, sql);

  return {
    ...settlement,
    debtId,
    debtAmount,
    reason,
    note,
  };
}

/**
 * Deletes an `e2e-*` settlement and all of its child rows from the dev `analytics` DB.
 * Refuses to delete rows whose `settlement_number` does not start with `STL-E2E-`.
 */
export function cleanupE2eSettlement(settlementId: string): void {
  const env = loadE2eEnv();
  const dbUrl = resolveDevAnalyticsDbUrl(env);
  const idLit = sqlLiteral(settlementId);

  const sql = `
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM settlements
        WHERE id = ${idLit}::uuid AND settlement_number LIKE 'STL-E2E-%'
      ) THEN
        DELETE FROM settlement_notes WHERE settlement_id = ${idLit}::uuid;
        DELETE FROM settlement_payouts WHERE settlement_id = ${idLit}::uuid;
        DELETE FROM settlement_holds WHERE settlement_id = ${idLit}::uuid;
        DELETE FROM settlement_approval_revocations WHERE settlement_id = ${idLit}::uuid;
        DELETE FROM settlement_lines WHERE settlement_id = ${idLit}::uuid;
        DELETE FROM organizer_debt_payments
        WHERE debt_id IN (SELECT id FROM organizer_debts WHERE settlement_id = ${idLit}::uuid);
        DELETE FROM organizer_debts WHERE settlement_id = ${idLit}::uuid;
        DELETE FROM outbox_events WHERE aggregate_id = ${idLit};
        DELETE FROM settlements WHERE id = ${idLit}::uuid AND settlement_number LIKE 'STL-E2E-%';
      END IF;
    END $$;
  `;

  runAnalyticsSql(dbUrl, sql);
}
