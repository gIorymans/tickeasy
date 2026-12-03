import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { loadE2eEnv } from "./auth";

const ALLOWED_DEV_DB_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "tickeasy-dev"]);
const ALLOWED_BOOKING_DB_NAMES = new Set(["booking", "booking_dev", "tickeasy_booking_dev"]);
const FORBIDDEN_HOST_TOKENS = ["prod", "prd", "production", "rds.amazonaws.com", "amazonaws.com"];

/**
 * Resolves the dev Booking PostgreSQL URL from `E2E_BOOKING_DB_URL` or by swapping
 * the database name of `E2E_IDENTITY_DB_URL` to `booking`, enforcing strict dev-only guards.
 */
export function resolveDevBookingDbUrl(env = loadE2eEnv()): string {
  if (process.env.NODE_ENV === "production") {
    throw new Error("Refusing to run E2E booking SQL when NODE_ENV=production.");
  }

  let rawUrl = env.E2E_BOOKING_DB_URL?.trim();
  if (!rawUrl && env.E2E_IDENTITY_DB_URL?.trim()) {
    const parsedIdentity = new URL(env.E2E_IDENTITY_DB_URL.trim());
    parsedIdentity.pathname = "/booking";
    rawUrl = parsedIdentity.toString();
  }

  if (!rawUrl) {
    throw new Error(
      "Missing E2E_BOOKING_DB_URL (or E2E_IDENTITY_DB_URL) in apps/web/e2e/.env.e2e.",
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
        `SAFETY GUARD: Refusing to run E2E booking SQL against potentially non-dev host "${hostname}".`,
      );
    }
  }
  if (!ALLOWED_DEV_DB_HOSTS.has(hostname)) {
    throw new Error(
      `SAFETY GUARD: Host "${hostname}" is not in allowed dev hosts (${[...ALLOWED_DEV_DB_HOSTS].join(", ")}).`,
    );
  }

  const dbName = parsed.pathname.replace(/^\/+/, "").toLowerCase();
  if (!ALLOWED_BOOKING_DB_NAMES.has(dbName)) {
    throw new Error(
      `SAFETY GUARD: Database "${dbName}" is not an allowed dev Booking DB (${[...ALLOWED_BOOKING_DB_NAMES].join(", ")}).`,
    );
  }

  return rawUrl;
}

function runBookingSql(dbUrl: string, sql: string): string {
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
      `Failed to run booking SQL via psql/python psycopg: ${pyRes.stderr || pyRes.error?.message || "unknown error"}`,
    );
  }
  return (pyRes.stdout ?? "").trim();
}

function sqlLiteral(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

export interface SeededE2eRefundBatch {
  refundBatchId: string;
  refundRequestId: string;
  eventId: string;
  orgId: string;
  sessionId: string;
  succeededItemId: string;
  succeededOrderId: string;
  actionRequiredItemId: string;
  actionRequiredOrderId: string;
}

/**
 * Inserts a dev-only `e2e-*` refund batch (status = ACTION_REQUIRED) with 2 items:
 * 1 SUCCEEDED item and 1 ACTION_REQUIRED item so C7 can verify live progress & retry UI.
 */
export function seedE2eRefundBatch(options?: {
  label?: string;
  orgId?: string;
  eventId?: string;
  reasonType?: string;
}): SeededE2eRefundBatch {
  const env = loadE2eEnv();
  const dbUrl = resolveDevBookingDbUrl(env);

  const label = options?.label ?? `e2e-${Date.now()}-refund-batch`;
  const refundBatchId = crypto.randomUUID();
  const refundRequestId = crypto.randomUUID();
  const eventId = options?.eventId ?? crypto.randomUUID();
  const orgId = options?.orgId ?? env.E2E_ORG_ID ?? crypto.randomUUID();
  const sessionId = crypto.randomUUID();
  const reasonType = options?.reasonType ?? "EVENT_CANCELLED";
  const feeConfigVersion = `e2e-${Date.now().toString(36)}`;

  const succeededItemId = crypto.randomUUID();
  const succeededOrderId = crypto.randomUUID();
  const actionRequiredItemId = crypto.randomUUID();
  const actionRequiredOrderId = crypto.randomUUID();

  const sql = `
    BEGIN;
    INSERT INTO refund_batches (
      id, refund_request_id, event_id, org_id, session_ids,
      reason_type, fee_config_version, status,
      total_items, total_target_refund_amount, total_additional_refund_amount,
      currency, prepared_at, started_at, completed_at,
      version, created_at, updated_at
    ) VALUES (
      ${sqlLiteral(refundBatchId)}::uuid,
      ${sqlLiteral(refundRequestId)}::uuid,
      ${sqlLiteral(eventId)}::uuid,
      ${sqlLiteral(orgId)}::uuid,
      ARRAY[${sqlLiteral(sessionId)}::uuid],
      ${sqlLiteral(reasonType)},
      ${sqlLiteral(feeConfigVersion)},
      'ACTION_REQUIRED',
      2, 2500000, 2500000,
      'VND',
      NOW() - INTERVAL '20 minutes',
      NOW() - INTERVAL '18 minutes',
      NULL,
      0,
      NOW() - INTERVAL '20 minutes',
      NOW() - INTERVAL '5 minutes'
    );

    INSERT INTO refund_batch_items (
      id, refund_batch_id, refund_request_id, order_id, session_id,
      reason_type, target_refund_amount, previous_refunded_amount, refund_amount,
      currency, status, idempotency_key, payment_refund_id,
      gateway_refund_fee_amount, fee_config_version,
      payment_attempt_count, manual_retry_count,
      next_retry_at, processing_started_at, succeeded_at, failed_at,
      last_error_code, last_error_message, action_required_reason,
      version, created_at, updated_at
    ) VALUES
      (
        ${sqlLiteral(succeededItemId)}::uuid,
        ${sqlLiteral(refundBatchId)}::uuid,
        ${sqlLiteral(refundRequestId)}::uuid,
        ${sqlLiteral(succeededOrderId)}::uuid,
        ${sqlLiteral(sessionId)}::uuid,
        ${sqlLiteral(reasonType)},
        1000000, 0, 1000000,
        'VND', 'SUCCEEDED',
        ${sqlLiteral(`${refundRequestId}:${succeededOrderId}`)},
        ${sqlLiteral(crypto.randomUUID())}::uuid,
        0, ${sqlLiteral(feeConfigVersion)},
        1, 0,
        NULL,
        NOW() - INTERVAL '18 minutes',
        NOW() - INTERVAL '17 minutes',
        NULL,
        NULL, NULL, NULL,
        0,
        NOW() - INTERVAL '20 minutes',
        NOW() - INTERVAL '17 minutes'
      ),
      (
        ${sqlLiteral(actionRequiredItemId)}::uuid,
        ${sqlLiteral(refundBatchId)}::uuid,
        ${sqlLiteral(refundRequestId)}::uuid,
        ${sqlLiteral(actionRequiredOrderId)}::uuid,
        ${sqlLiteral(sessionId)}::uuid,
        ${sqlLiteral(reasonType)},
        1500000, 0, 1500000,
        'VND', 'ACTION_REQUIRED',
        ${sqlLiteral(`${refundRequestId}:${actionRequiredOrderId}`)},
        NULL,
        0, ${sqlLiteral(feeConfigVersion)},
        3, 0,
        NULL,
        NOW() - INTERVAL '15 minutes',
        NULL,
        NOW() - INTERVAL '10 minutes',
        'PAYMENT_PROVIDER_REJECTED',
        ${sqlLiteral(`${label} — Cổng thanh toán tạm từ chối hoàn tiền`)},
        'PROVIDER_MANUAL_INTERVENTION_REQUIRED',
        0,
        NOW() - INTERVAL '20 minutes',
        NOW() - INTERVAL '10 minutes'
      );
    COMMIT;
  `;

  runBookingSql(dbUrl, sql);

  return {
    refundBatchId,
    refundRequestId,
    eventId,
    orgId,
    sessionId,
    succeededItemId,
    succeededOrderId,
    actionRequiredItemId,
    actionRequiredOrderId,
  };
}

/**
 * Deletes an `e2e-*` refund batch and its items from the dev `booking` DB.
 * Refuses to delete rows whose `fee_config_version` does not start with `e2e-`.
 */
export function cleanupE2eRefundBatch(refundBatchId: string): void {
  const env = loadE2eEnv();
  const dbUrl = resolveDevBookingDbUrl(env);
  const idLit = sqlLiteral(refundBatchId);

  const sql = `
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM refund_batches
        WHERE id = ${idLit}::uuid AND fee_config_version LIKE 'e2e-%'
      ) THEN
        DELETE FROM refund_batch_items WHERE refund_batch_id = ${idLit}::uuid;
        DELETE FROM refund_batches WHERE id = ${idLit}::uuid AND fee_config_version LIKE 'e2e-%';
      END IF;
    END $$;
  `;

  runBookingSql(dbUrl, sql);
}
