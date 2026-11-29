import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { values: options } = parseArgs({
  options: {
    base: { type: "string" },
    token: { type: "string" },
    cookie: { type: "string" },
    from: { type: "string" },
    to: { type: "string" },
    settlement: { type: "string" },
    debt: { type: "string" },
    batch: { type: "string" },
    capture: { type: "string" },
    "with-export": { type: "boolean", default: false },
    "skip-download": { type: "boolean", default: false },
    help: { type: "boolean", short: "h", default: false },
  },
  allowPositionals: false,
});

if (options.help) {
  console.log(`Usage: npm run smoke:admin -- --token <platform-admin-jwt>

Options
  --base <url>         Gateway base URL (default SMOKE_BASE_URL or http://localhost:8080)
  --token <jwt>        Bearer token of a platform admin (or SMOKE_TOKEN)
  --cookie <value>     Raw Cookie header instead of a bearer token (or SMOKE_COOKIE)
  --from <yyyy-MM-dd>  Period start (default 29 days before today)
  --to <yyyy-MM-dd>    Period end (default today)
  --settlement <uuid>  Read one settlement and its active holds
  --debt <uuid>        Read one debt and its payments
  --batch <uuid>       Read one refund batch
  --capture <dir>      Write the real payloads as fixtures for npm test
  --with-export        Also create a settlement export and open its file
  --skip-download      Do not fetch the presigned export URL
`);
  process.exit(0);
}

const base = (options.base ?? process.env.SMOKE_BASE_URL ?? "http://localhost:8080").replace(/\/+$/, "");
const token = options.token ?? process.env.SMOKE_TOKEN ?? "";
const cookie = options.cookie ?? process.env.SMOKE_COOKIE ?? "";
const today = new Date();
const from = options.from ?? new Date(today.getTime() - 29 * 86400000).toISOString().slice(0, 10);
const to = options.to ?? today.toISOString().slice(0, 10);
const settlementId = options.settlement ?? "";
const debtId = options.debt ?? "";
const batchId = options.batch ?? "";
const captureDir = options.capture ?? "";
const periodQuery = `from=${from}&to=${to}`;

if (!token && !cookie) {
  console.error("Missing --token <jwt> or --cookie <value> (or SMOKE_TOKEN / SMOKE_COOKIE).");
  process.exit(2);
}

const results = [];

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

function isInstant(value) {
  return typeof value === "string" && value.includes("T") && !Number.isNaN(Date.parse(value));
}

function capture(name, data) {
  if (!captureDir) return;
  mkdirSync(captureDir, { recursive: true });
  writeFileSync(join(captureDir, `${name}.json`), `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

async function check(name, run) {
  try {
    const detail = await run();
    results.push({ name, ok: true });
    console.log(`PASS  ${name}${detail ? `  (${detail})` : ""}`);
  } catch (error) {
    results.push({ name, ok: false });
    console.error(`FAIL  ${name}  ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function api(path, init = {}) {
  const headers = {
    Accept: "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(cookie ? { Cookie: cookie } : {}),
    ...(init.headers ?? {}),
  };
  const response = await fetch(`${base}${path}`, { ...init, headers });
  const text = await response.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  return { status: response.status, body };
}

function dataOf(body) {
  expect(body && typeof body === "object", "the response has no JSON body");
  expect("data" in body, "the response has no data envelope");
  return body.data;
}

function errorOf(body) {
  if (!body || typeof body !== "object") return "no body";
  const code = body.code ?? body.error?.code;
  return code ? String(code) : "no error code";
}

function okOrThrow(response, path) {
  expect(
    response.status >= 200 && response.status < 300,
    `${path} answered ${response.status} ${errorOf(response.body)}`,
  );
}

function expectMoney(value, path) {
  expect(Number.isInteger(value), `${path} is not an integer amount`);
}

await check("Dashboard summary", async () => {
  const response = await api(`/api/v1/admin/dashboard/summary?${periodQuery}`);
  okOrThrow(response, "dashboard-summary");
  const data = dataOf(response.body);
  expect(typeof data.from === "string", "from is missing");
  expect(typeof data.currency === "string", "currency is missing");
  for (const side of ["current", "previous"]) {
    expectMoney(data[side]?.gmv, `${side}.gmv`);
    expectMoney(data[side]?.platformFeeRevenue, `${side}.platformFeeRevenue`);
    expect(Number.isInteger(data[side]?.ticketsSold), `${side}.ticketsSold`);
  }
  capture("dashboard-summary", data);
  return `gmv=${data.current.gmv}`;
});

await check("Dashboard GMV", async () => {
  const response = await api(`/api/v1/admin/dashboard/gmv?${periodQuery}`);
  okOrThrow(response, "dashboard-gmv");
  const data = dataOf(response.body);
  expectMoney(data.totalGmv, "totalGmv");
  expect(Array.isArray(data.points), "points is not an array");
  data.points.forEach((point, index) => {
    expect(typeof point.date === "string", `points[${index}].date`);
    expectMoney(point.gmv, `points[${index}].gmv`);
    expectMoney(point.previousGmv, `points[${index}].previousGmv`);
  });
  capture("dashboard-gmv", data);
  return `${data.points.length} points`;
});

await check("Dashboard top events", async () => {
  const response = await api(`/api/v1/admin/dashboard/top-events?${periodQuery}&limit=10&sortBy=gmv`);
  okOrThrow(response, "dashboard-top-events");
  const data = dataOf(response.body);
  expect(Array.isArray(data.items), "items is not an array");
  data.items.forEach((item, index) => {
    expect(typeof item.eventId === "string", `items[${index}].eventId`);
    expect(item.eventNameVi === null || typeof item.eventNameVi === "string", `items[${index}].eventNameVi`);
    expectMoney(item.gmv, `items[${index}].gmv`);
    expectMoney(item.platformFeeAmount, `items[${index}].platformFeeAmount`);
  });
  capture("dashboard-top-events", data);
  return `${data.items.length} events`;
});

await check("Settlements page", async () => {
  const response = await api("/api/v1/admin/settlements?page=0&size=25&sortBy=payoutDueAt&sortDirection=ASC");
  okOrThrow(response, "settlements");
  const data = dataOf(response.body);
  expect(Array.isArray(data.content), "content is not an array");
  expect(data.page === 0, `page is ${data.page}, expected zero-based`);
  expect(Number.isInteger(data.totalElements), "totalElements is not an integer");
  data.content.forEach((row, index) => {
    expectMoney(row.grossAmount, `content[${index}].grossAmount`);
    expectMoney(row.orgNetAmount, `content[${index}].orgNetAmount`);
    expect(typeof row.status === "string", `content[${index}].status`);
  });
  capture("settlement-page", data);
  return `${data.content.length} rows of ${data.totalElements}`;
});

await check("Debts page", async () => {
  const response = await api("/api/v1/admin/debts?page=0&size=25&sortBy=createdAt&sortDirection=DESC");
  okOrThrow(response, "debts");
  const data = dataOf(response.body);
  expect(Array.isArray(data.content), "content is not an array");
  data.content.forEach((row, index) => {
    expectMoney(row.amount, `content[${index}].amount`);
    expectMoney(row.remainingAmount, `content[${index}].remainingAmount`);
    expect(typeof row.status === "string", `content[${index}].status`);
  });
  capture("debt-page", data);
  return `${data.content.length} rows of ${data.totalElements}`;
});

if (settlementId) {
  await check("Settlement detail", async () => {
    const response = await api(`/api/v1/admin/settlements/${encodeURIComponent(settlementId)}`);
    okOrThrow(response, "settlement");
    const data = dataOf(response.body);
    expectMoney(data.orgNetAmount, "orgNetAmount");
    expectMoney(data.remainingPayoutAmount, "remainingPayoutAmount");
    expect(Array.isArray(data.holds), "holds is not an array");
    expect(Array.isArray(data.payouts), "payouts is not an array");
    expect(Array.isArray(data.notes), "notes is not an array");
    const activeHolds = data.holds.filter((hold) => hold.status === "ACTIVE");
    data.payouts.forEach((payout, index) => {
      expect(isInstant(payout.paidAt), `payouts[${index}].paidAt`);
      expect(typeof payout.bankTransRef === "string", `payouts[${index}].bankTransRef`);
    });
    capture("settlement-detail", data);
    return `${activeHolds.length} active holds, ${data.payouts.length} payouts`;
  });
}

if (debtId) {
  await check("Debt detail", async () => {
    const response = await api(`/api/v1/admin/debts/${encodeURIComponent(debtId)}`);
    okOrThrow(response, "debt");
    const data = dataOf(response.body);
    expectMoney(data.remainingAmount, "remainingAmount");
    expect(Array.isArray(data.payments), "payments is not an array");
    data.payments.forEach((payment, index) => {
      expect(typeof payment.status === "string", `payments[${index}].status`);
      expectMoney(payment.amount, `payments[${index}].amount`);
    });
    capture("debt-detail", data);
    return `${data.payments.length} payments`;
  });
}

if (batchId) {
  await check("Refund batch", async () => {
    const response = await api(`/api/v1/admin/refund-batches/${encodeURIComponent(batchId)}`);
    okOrThrow(response, "refund-batch");
    const data = dataOf(response.body);
    expect(Number.isInteger(data.totalItems), "totalItems is not an integer");
    expect(Array.isArray(data.items), "items is not an array");
    data.items.forEach((item, index) => {
      expect(typeof item.itemId === "string", `items[${index}].itemId`);
      expect(typeof item.status === "string", `items[${index}].status`);
    });
    capture("refund-batch", data);
    return `${data.succeededItems}/${data.totalItems} refunded`;
  });
}

if (options["with-export"]) {
  await check("Settlement export", async () => {
    const response = await api("/api/v1/admin/settlement-exports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    okOrThrow(response, "settlement-exports");
    const data = dataOf(response.body);
    expect(typeof data.exportId === "string", "exportId is missing");
    expect(data.status === "COMPLETED", `export ended ${data.status}`);
    expect(typeof data.downloadUrl === "string" && data.downloadUrl.length > 0, "downloadUrl is missing");
    if (!options["skip-download"]) {
      const download = await fetch(data.downloadUrl, { headers: { Range: "bytes=0-1" } });
      expect(download.ok || download.status === 206, `presigned URL answered ${download.status}`);
    }
    capture("settlement-export", data);
    return `${data.rowCount} rows, ${data.fileName ?? "no file name"}`;
  });
}

const failures = results.filter((result) => !result.ok);
console.log("");
console.log(`=== ${results.length - failures.length}/${results.length} checks passed against ${base} ===`);
if (captureDir && failures.length === 0) {
  console.log(`Fixtures refreshed in ${captureDir}`);
}
process.exitCode = failures.length > 0 ? 1 : 0;
