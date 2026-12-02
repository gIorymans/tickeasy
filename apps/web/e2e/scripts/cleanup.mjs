#!/usr/bin/env node
/**
 * Basic E2E data cleanup script for Tickeasy dev environment.
 *
 * Scope & safety rules:
 *   - ONLY targets records whose name/slug/code/email starts with `e2e-` (case-insensitive).
 *   - NEVER touches non-`e2e-` records.
 *   - NEVER touches the 5 fixed E2E accounts (`e2e.*@tickeasy.test`) or the fixed E2E organization.
 *   - Prefers API actions (delete draft, withdraw submission, pause sales, delete seat map,
 *     revoke invitation, pause voucher).
 *
 * Flags:
 *   --older-than <duration>  Age threshold (default: 1d). Supports Ns, Nm, Nh, Nd, or 0 (all e2e-*).
 *   --dry-run                Print what would be cleaned without mutating anything.
 *   --help                   Show usage.
 */
import { ENV_E2E_PATH, GatewayApiError, gatewayRequest, loadE2eEnv } from "./e2e-env.mjs";

const E2E_DATA_PREFIX = "e2e-";

function printHelp() {
  console.log(`Usage: npm run e2e:cleanup -- [--older-than 1d] [--dry-run] [--help]

Cleans E2E-created records prefixed with "e2e-" older than the given threshold.
Never touches non-"e2e-" data or the 5 fixed E2E accounts (e2e.*@tickeasy.test).

Options:
  --older-than <dur>  Minimum age to clean (default: 1d). Examples: 1d, 12h, 30m, 0
  --dry-run           List matching items without deleting/pausing them
  --help              Show this help message

Reads credentials from ${ENV_E2E_PATH}.`);
}

function parseDurationMs(raw) {
  if (raw === "0") return 0;
  const match = /^(\d+)([smhd])$/i.exec(String(raw).trim());
  if (!match) {
    throw new Error(`Invalid --older-than value "${raw}". Expected e.g. 1d, 12h, 30m, 60s, or 0.`);
  }
  const amount = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = { s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 };
  return amount * multipliers[unit];
}

function parseArgs(argv) {
  let olderThan = "1d";
  let dryRun = false;
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--help" || arg === "-h") {
      help = true;
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--older-than") {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error("--older-than requires a value (e.g. --older-than 1d)");
      }
      olderThan = next;
      i++;
    } else if (arg.startsWith("--older-than=")) {
      olderThan = arg.slice("--older-than=".length);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { olderThanMs: parseDurationMs(olderThan), olderThanRaw: olderThan, dryRun, help };
}

function hasE2ePrefix(value) {
  return typeof value === "string" && value.trim().toLowerCase().startsWith(E2E_DATA_PREFIX);
}

/**
 * Resolves a record's creation timestamp from `createdAt`/`updatedAt` or an embedded
 * `e2e-<epochMs>` / `e2e-<epochSec>` prefix in its name/slug/code.
 */
function resolveTimestampMs(candidates, isoDate) {
  if (isoDate) {
    const parsed = Date.parse(isoDate);
    if (!Number.isNaN(parsed)) return parsed;
  }
  for (const text of candidates) {
    if (typeof text !== "string") continue;
    const match = /^e2e-(\d{10,13})\b/i.exec(text.trim());
    if (match) {
      const num = Number(match[1]);
      return match[1].length === 10 ? num * 1000 : num;
    }
  }
  return null;
}

function isOlderThanCutoff(timestampMs, cutoffMs, olderThanMs) {
  if (olderThanMs === 0) return true;
  if (timestampMs === null) return false;
  return timestampMs <= cutoffMs;
}

async function signInOrNull(gatewayUrl, email, password, label) {
  if (!email || !password) {
    console.warn(`[cleanup] Skipping ${label} checks: missing credentials in ${ENV_E2E_PATH}`);
    return null;
  }
  const session = await gatewayRequest(gatewayUrl, "/api/v1/sessions", {
    method: "POST",
    body: { email, password },
  });
  return session?.accessToken ?? null;
}

async function fetchAllPages(gatewayUrl, token, basePath, pageSize = 100) {
  const items = [];
  let page = 0;
  let totalPages = 1;
  while (page < totalPages) {
    const sep = basePath.includes("?") ? "&" : "?";
    const result = await gatewayRequest(gatewayUrl, `${basePath}${sep}page=${page}&size=${pageSize}`, { token });
    const content = Array.isArray(result) ? result : (result?.content ?? []);
    items.push(...content);
    totalPages = typeof result?.totalPages === "number" ? result.totalPages : 1;
    page++;
  }
  return items;
}

async function cleanOrgEvents(gatewayUrl, token, cutoffMs, olderThanMs, dryRun, report) {
  const events = await fetchAllPages(gatewayUrl, token, "/api/v1/organizations/current/events");
  for (const event of events) {
    const nameVi = event.name?.vi ?? "";
    const nameEn = event.name?.en ?? "";
    const slug = event.slug ?? "";
    if (!hasE2ePrefix(nameVi) && !hasE2ePrefix(nameEn) && !hasE2ePrefix(slug)) continue;

    const ts = resolveTimestampMs([nameVi, nameEn, slug], event.createdAt ?? event.updatedAt);
    if (!isOlderThanCutoff(ts, cutoffMs, olderThanMs)) {
      report.events.skippedTooNew++;
      continue;
    }

    const label = nameVi || nameEn || slug || event.id;
    let action = "pause-sales";
    if (event.status === "DRAFT") action = "delete-draft";
    else if (event.status === "PENDING_REVIEW") action = "withdraw-and-delete";
    else if (event.salePaused) {
      report.events.skippedAlreadyClean++;
      continue;
    }

    report.items.push({ type: "event", id: event.id, label, status: event.status, action });
    if (dryRun) continue;

    try {
      if (action === "delete-draft") {
        await gatewayRequest(gatewayUrl, `/api/v1/organizations/current/events/${encodeURIComponent(event.id)}`, {
          method: "DELETE",
          token,
        });
      } else if (action === "withdraw-and-delete") {
        await gatewayRequest(
          gatewayUrl,
          `/api/v1/organizations/current/events/${encodeURIComponent(event.id)}/submissions/current`,
          { method: "DELETE", token },
        );
        await gatewayRequest(gatewayUrl, `/api/v1/organizations/current/events/${encodeURIComponent(event.id)}`, {
          method: "DELETE",
          token,
        });
      } else {
        await gatewayRequest(
          gatewayUrl,
          `/api/v1/organizations/current/events/${encodeURIComponent(event.id)}/sales-pause`,
          { method: "POST", token, body: { reason: "E2E automated cleanup" } },
        );
      }
      report.events.cleaned++;
    } catch (err) {
      report.events.failed++;
      console.error(`[cleanup] Failed ${action} on event ${event.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

async function cleanOrgSeatMaps(gatewayUrl, token, cutoffMs, olderThanMs, dryRun, report) {
  let seatMaps = [];
  try {
    const res = await gatewayRequest(gatewayUrl, "/api/v1/organizations/current/seat-maps", { token });
    seatMaps = Array.isArray(res) ? res : (res?.content ?? []);
  } catch (err) {
    if (err instanceof GatewayApiError && err.status === 404) return;
    throw err;
  }

  for (const template of seatMaps) {
    if (!hasE2ePrefix(template.name)) continue;
    const ts = resolveTimestampMs([template.name], template.createdAt ?? template.updatedAt);
    if (!isOlderThanCutoff(ts, cutoffMs, olderThanMs)) {
      report.seatMaps.skippedTooNew++;
      continue;
    }

    report.items.push({ type: "seat-map", id: template.id, label: template.name, status: "-", action: "delete" });
    if (dryRun) continue;

    try {
      await gatewayRequest(gatewayUrl, `/api/v1/organizations/current/seat-maps/${encodeURIComponent(template.id)}`, {
        method: "DELETE",
        token,
      });
      report.seatMaps.cleaned++;
    } catch (err) {
      report.seatMaps.failed++;
      console.error(`[cleanup] Failed delete seat-map ${template.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

async function cleanOrgInvitations(gatewayUrl, token, fixedEmails, cutoffMs, olderThanMs, dryRun, report) {
  const invitations = await fetchAllPages(gatewayUrl, token, "/api/v1/organizations/current/invitations?status=PENDING");
  for (const inv of invitations) {
    const email = (inv.email || "").trim().toLowerCase();
    // Never touch the 5 fixed E2E accounts (e2e.*@tickeasy.test); only ephemeral e2e-* invitations.
    if (!hasE2ePrefix(email) || fixedEmails.has(email)) continue;

    const ts = resolveTimestampMs([email], inv.createdAt);
    if (!isOlderThanCutoff(ts, cutoffMs, olderThanMs)) {
      report.invitations.skippedTooNew++;
      continue;
    }

    report.items.push({ type: "invitation", id: inv.id, label: email, status: inv.status, action: "revoke" });
    if (dryRun) continue;

    try {
      await gatewayRequest(gatewayUrl, `/api/v1/organizations/current/invitations/${encodeURIComponent(inv.id)}`, {
        method: "DELETE",
        token,
      });
      report.invitations.cleaned++;
    } catch (err) {
      report.invitations.failed++;
      console.error(`[cleanup] Failed revoke invitation ${inv.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

async function cleanAdminVouchers(gatewayUrl, token, cutoffMs, olderThanMs, dryRun, report) {
  let vouchers = [];
  try {
    vouchers = await fetchAllPages(gatewayUrl, token, "/api/v1/admin/vouchers?keyword=e2e-");
  } catch (err) {
    if (err instanceof GatewayApiError && (err.status === 404 || err.status === 503)) {
      console.warn(`[cleanup] Skipping admin vouchers (${err.code})`);
      return;
    }
    throw err;
  }

  for (const voucher of vouchers) {
    if (!hasE2ePrefix(voucher.code) && !hasE2ePrefix(voucher.name)) continue;
    if (voucher.status !== "ACTIVE") {
      report.vouchers.skippedAlreadyClean++;
      continue;
    }
    const ts = resolveTimestampMs([voucher.code, voucher.name], voucher.createdAt ?? voucher.updatedAt);
    if (!isOlderThanCutoff(ts, cutoffMs, olderThanMs)) {
      report.vouchers.skippedTooNew++;
      continue;
    }

    const label = voucher.code || voucher.name || voucher.id;
    report.items.push({ type: "voucher", id: voucher.id, label, status: voucher.status, action: "pause" });
    if (dryRun) continue;

    try {
      await gatewayRequest(gatewayUrl, `/api/v1/admin/vouchers/${encodeURIComponent(voucher.id)}/pause`, {
        method: "POST",
        token,
      });
      report.vouchers.cleaned++;
    } catch (err) {
      report.vouchers.failed++;
      console.error(`[cleanup] Failed pause voucher ${voucher.id}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

async function main() {
  const { olderThanMs, olderThanRaw, dryRun, help } = parseArgs(process.argv.slice(2));
  if (help) {
    printHelp();
    return;
  }

  const env = loadE2eEnv();
  const gatewayUrl = env.E2E_GATEWAY_URL || "http://localhost:8080";
  const cutoffMs = Date.now() - olderThanMs;

  const fixedEmails = new Set(
    [
      env.E2E_BUYER_EMAIL,
      env.E2E_ORG_MANAGER_EMAIL,
      env.E2E_EVENT_MANAGER_EMAIL,
      env.E2E_CHECKIN_STAFF_EMAIL,
      env.E2E_ADMIN_EMAIL,
    ]
      .filter(Boolean)
      .map((e) => e.trim().toLowerCase()),
  );

  const report = {
    events: { cleaned: 0, skippedTooNew: 0, skippedAlreadyClean: 0, failed: 0 },
    seatMaps: { cleaned: 0, skippedTooNew: 0, skippedAlreadyClean: 0, failed: 0 },
    invitations: { cleaned: 0, skippedTooNew: 0, skippedAlreadyClean: 0, failed: 0 },
    vouchers: { cleaned: 0, skippedTooNew: 0, skippedAlreadyClean: 0, failed: 0 },
    items: [],
  };

  console.log(
    `[cleanup] Mode=${dryRun ? "DRY-RUN" : "APPLY"} | older-than=${olderThanRaw} | prefix="${E2E_DATA_PREFIX}" | gateway=${gatewayUrl}`,
  );

  const orgToken = await signInOrNull(
    gatewayUrl,
    env.E2E_ORG_MANAGER_EMAIL,
    env.E2E_ORG_MANAGER_PASSWORD,
    "org-manager",
  );
  if (orgToken) {
    await cleanOrgEvents(gatewayUrl, orgToken, cutoffMs, olderThanMs, dryRun, report);
    await cleanOrgSeatMaps(gatewayUrl, orgToken, cutoffMs, olderThanMs, dryRun, report);
    await cleanOrgInvitations(gatewayUrl, orgToken, fixedEmails, cutoffMs, olderThanMs, dryRun, report);
  }

  const adminToken = await signInOrNull(gatewayUrl, env.E2E_ADMIN_EMAIL, env.E2E_ADMIN_PASSWORD, "admin");
  if (adminToken) {
    await cleanAdminVouchers(gatewayUrl, adminToken, cutoffMs, olderThanMs, dryRun, report);
  }

  if (dryRun) {
    console.log(`\n[cleanup] Dry-run matched ${report.items.length} item(s):`);
    for (const item of report.items) {
      console.log(`  - [${item.type}] ${item.id} | ${item.label} (status=${item.status}) -> ${item.action}`);
    }
  } else {
    console.log("\n[cleanup] Summary:");
    for (const key of ["events", "seatMaps", "invitations", "vouchers"]) {
      const s = report[key];
      console.log(
        `  - ${key.padEnd(12)} cleaned=${s.cleaned} skippedTooNew=${s.skippedTooNew} skippedClean=${s.skippedAlreadyClean} failed=${s.failed}`,
      );
    }
  }

  const totalFailed =
    report.events.failed + report.seatMaps.failed + report.invitations.failed + report.vouchers.failed;
  if (totalFailed > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(`[cleanup] FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
