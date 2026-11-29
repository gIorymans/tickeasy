import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const { values: options } = parseArgs({
  options: {
    base: { type: "string" },
    token: { type: "string" },
    cookie: { type: "string" },
    event: { type: "string" },
    order: { type: "string" },
    capture: { type: "string" },
    "export-timeout-ms": { type: "string" },
    "skip-download": { type: "boolean", default: false },
    help: { type: "boolean", short: "h", default: false },
  },
  allowPositionals: false,
});

if (options.help) {
  console.log(`Usage: npm run smoke:org -- --event <uuid> [--token <jwt> | --cookie <cookie>]

Options
  --base <url>              Gateway base URL (default SMOKE_BASE_URL or http://localhost:8080)
  --token <jwt>             Bearer token of an organization manager (or SMOKE_TOKEN)
  --cookie <value>          Raw Cookie header instead of a bearer token (or SMOKE_COOKIE)
  --event <uuid>            Event to read (or SMOKE_EVENT_ID)
  --order <uuid>            Optional paid order to check the cancellation endpoints
  --capture <dir>           Write the real payloads as fixtures for npm test
  --export-timeout-ms <ms>  Export job timeout (default 60000)
  --skip-download           Do not fetch the presigned export URL
`);
  process.exit(0);
}

const base = (options.base ?? process.env.SMOKE_BASE_URL ?? "http://localhost:8080").replace(/\/+$/, "");
const token = options.token ?? process.env.SMOKE_TOKEN ?? "";
const cookie = options.cookie ?? process.env.SMOKE_COOKIE ?? "";
const eventId = options.event ?? process.env.SMOKE_EVENT_ID ?? "";
const orderId = options.order ?? process.env.SMOKE_ORDER_ID ?? "";
const captureDir = options.capture ?? "";
const exportTimeoutMs = Number(options["export-timeout-ms"] ?? 60000);

if (!eventId) {
  console.error("Missing --event <uuid> (or SMOKE_EVENT_ID).");
  process.exit(2);
}
if (!token && !cookie) {
  console.error("Missing --token <jwt> or --cookie <value> (or SMOKE_TOKEN / SMOKE_COOKIE).");
  process.exit(2);
}

const results = [];

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

function isIsoDate(value) {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/u.test(value) && !Number.isNaN(Date.parse(value));
}

function isInstant(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value)) && value.includes("T");
}

function capture(name, data) {
  if (!captureDir) return;
  mkdirSync(captureDir, { recursive: true });
  writeFileSync(join(captureDir, `${name}.json`), `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

async function check(name, run) {
  try {
    const detail = await run();
    results.push({ name, ok: true, detail: detail ?? "" });
    console.log(`PASS  ${name}${detail ? `  (${detail})` : ""}`);
  } catch (error) {
    results.push({ name, ok: false, detail: error instanceof Error ? error.message : String(error) });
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
  return { status: response.status, body, text };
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

const orgPath = `/api/v1/organizations/current/events/${encodeURIComponent(eventId)}`;

await check("Catalog event", async () => {
  const response = await api(orgPath);
  okOrThrow(response, "event");
  const data = dataOf(response.body);
  expect(data.id === eventId, `data.id is ${data.id}, not the requested event`);
  expect(data.saleStartAt === null || isInstant(data.saleStartAt), "saleStartAt is not an ISO instant");
  capture("catalog-event", data);
  return `saleStartAt=${data.saleStartAt ?? "null"}`;
});

await check("Catalog ticket-types", async () => {
  const response = await api(`${orgPath}/ticket-types`);
  okOrThrow(response, "ticket-types");
  const data = dataOf(response.body);
  expect(Array.isArray(data), "data is not an array");
  data.forEach((item, index) => {
    expect(typeof item.id === "string", `[${index}].id is not a string`);
    expect(item.name && typeof item.name === "object", `[${index}].name is missing`);
    expect(
      item.name.vi === null || typeof item.name.vi === "string",
      `[${index}].name.vi is neither string nor null`,
    );
    expect(item.price === null || Number.isInteger(item.price), `[${index}].price is not an integer`);
    expect(
      item.totalQuantity === null || Number.isInteger(item.totalQuantity),
      `[${index}].totalQuantity is not an integer`,
    );
  });
  capture("catalog-ticket-types", data);
  return `${data.length} classes`;
});

await check("Analytics overview", async () => {
  const response = await api(`${orgPath}/overview`);
  okOrThrow(response, "overview");
  const data = dataOf(response.body);
  expect(isIsoDate(data.salesFrom), "salesFrom is not a date");
  expect(isIsoDate(data.salesThrough), "salesThrough is not a date");
  expect(isInstant(data.updatedAt), "updatedAt is not an ISO instant");
  expect(isInstant(data.serverTime), "serverTime is not an ISO instant");
  expect(Array.isArray(data.ticketClasses), "ticketClasses is not an array");
  expect(Array.isArray(data.dailySales), "dailySales is not an array");
  expect(Array.isArray(data.sessions), "sessions is not an array");
  data.ticketClasses.forEach((row, index) => {
    expect(typeof row.ticketClassId === "string", `ticketClasses[${index}].ticketClassId`);
    expect(Number.isInteger(row.ticketsSold), `ticketClasses[${index}].ticketsSold`);
    expect(Number.isInteger(row.ticketsRefunded), `ticketClasses[${index}].ticketsRefunded`);
    expect(Number.isInteger(row.grossAmount), `ticketClasses[${index}].grossAmount`);
    expect(Number.isInteger(row.refundedAmount), `ticketClasses[${index}].refundedAmount`);
  });
  data.sessions.forEach((row, index) => {
    expect(typeof row.sessionId === "string", `sessions[${index}].sessionId`);
    expect(Number.isInteger(row.totalTickets), `sessions[${index}].totalTickets`);
    expect(Number.isInteger(row.checkedInTickets), `sessions[${index}].checkedInTickets`);
    expect(row.startsAt === null || isInstant(row.startsAt), `sessions[${index}].startsAt`);
  });
  capture("overview-report", data);
  return `${data.ticketClasses.length} classes, ${data.sessions.length} sessions, ${data.dailySales.length} day rows`;
});

await check("Analytics sales-daily", async () => {
  const today = new Date();
  const from = new Date(today.getTime() - 30 * 86400000).toISOString().slice(0, 10);
  const to = today.toISOString().slice(0, 10);
  const response = await api(`${orgPath}/sales-daily?from=${from}&to=${to}`);
  okOrThrow(response, "sales-daily");
  const data = dataOf(response.body);
  expect(isIsoDate(data.from), "from is not a date");
  expect(isIsoDate(data.to), "to is not a date");
  expect(Number.isInteger(data.totalTicketsSold), "totalTicketsSold is not an integer");
  expect(Number.isInteger(data.totalNetAmount), "totalNetAmount is not an integer");
  expect(Array.isArray(data.items), "items is not an array");
  capture("sales-daily", data);
  return `${data.items.length} rows`;
});

await check("Analytics checkin-stats", async () => {
  const response = await api(`${orgPath}/checkin-stats`);
  okOrThrow(response, "checkin-stats");
  const data = dataOf(response.body);
  expect(Number.isInteger(data.totalTickets), "totalTickets is not an integer");
  expect(Number.isInteger(data.checkedInTickets), "checkedInTickets is not an integer");
  expect(typeof data.checkinRatePercent === "number", "checkinRatePercent is not a number");
  expect(Array.isArray(data.sessions), "sessions is not an array");
  capture("checkin-stats", data);
  return `${data.checkedInTickets}/${data.totalTickets}`;
});

await check("Attendees page", async () => {
  const response = await api(`${orgPath}/attendees?page=0&size=50`);
  okOrThrow(response, "attendees");
  const data = dataOf(response.body);
  expect(Array.isArray(data.content), "content is not an array");
  expect(data.page === 0, `page is ${data.page}, expected the zero-based first page`);
  expect(data.size === 50, `size is ${data.size}, expected 50`);
  expect(Number.isInteger(data.totalElements), "totalElements is not an integer");
  expect(Number.isInteger(data.totalPages), "totalPages is not an integer");
  expect(
    Array.isArray(data.ticketClasses) && data.ticketClasses.every((name) => typeof name === "string"),
    "ticketClasses is not an array of class names",
  );
  data.content.forEach((row, index) => {
    expect(typeof row.id === "string", `content[${index}].id`);
    expect(typeof row.orderId === "string", `content[${index}].orderId`);
    expect(typeof row.status === "string", `content[${index}].status`);
    expect(
      row.customerPhoneMasked === null ||
        row.customerPhoneMasked === "" ||
        row.customerPhoneMasked.includes("*"),
      `content[${index}].customerPhoneMasked is not masked`,
    );
  });
  capture("attendee-page", data);
  return `${data.content.length} rows of ${data.totalElements}`;
});

await check("Attendee export job", async () => {
  const created = await api(`${orgPath}/attendee-exports`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  expect(
    created.status === 200 || created.status === 202,
    `create answered ${created.status} ${errorOf(created.body)}`,
  );
  let job = dataOf(created.body);
  expect(typeof job.exportId === "string", "exportId is missing");
  const deadline = Date.now() + exportTimeoutMs;
  while (job.status !== "COMPLETED" && job.status !== "FAILED" && Date.now() < deadline) {
    await new Promise((resolve) => setTimeout(resolve, 1500));
    const polled = await api(`${orgPath}/attendee-exports/${encodeURIComponent(job.exportId)}`);
    okOrThrow(polled, "attendee-exports/{exportId}");
    job = dataOf(polled.body);
  }
  expect(job.status === "COMPLETED", `job ended ${job.status} ${job.errorMessage ?? ""}`.trim());
  expect(typeof job.downloadUrl === "string" && job.downloadUrl.length > 0, "downloadUrl is missing");
  if (!options["skip-download"]) {
    const download = await fetch(job.downloadUrl, { headers: { Range: "bytes=0-1" } });
    expect(
      download.ok || download.status === 206,
      `presigned URL answered ${download.status}`,
    );
  }
  capture("attendee-export", job);
  return `${job.rowCount ?? 0} rows, ${job.fileName ?? "no file name"}`;
});

if (orderId) {
  await check("Cancellation quote", async () => {
    const response = await api(`/api/v1/orders/${encodeURIComponent(orderId)}/cancellation-quote`);
    okOrThrow(response, "cancellation-quote");
    const data = dataOf(response.body);
    expect(typeof data.isCancellable === "boolean", "isCancellable is not a boolean");
    expect(Number.isInteger(data.refundBaseAmount), "refundBaseAmount is not an integer");
    expect(Number.isInteger(data.refundRateBp), "refundRateBp is not an integer");
    expect(Number.isInteger(data.refundAmount), "refundAmount is not an integer");
    expect(Array.isArray(data.tickets), "tickets is not an array");
    data.tickets.forEach((ticket, index) => {
      expect(typeof ticket.orderItemId === "string", `tickets[${index}].orderItemId`);
      expect(Number.isInteger(ticket.paidPrice), `tickets[${index}].paidPrice`);
      expect(
        ticket.ticketClassName === null || typeof ticket.ticketClassName === "string",
        `tickets[${index}].ticketClassName`,
      );
    });
    capture("cancellation-quote", data);
    return data.isCancellable ? `refund ${data.refundAmount}` : `blocked ${data.blockedReason}`;
  });

  await check("Cancellation state", async () => {
    const response = await api(`/api/v1/orders/${encodeURIComponent(orderId)}/cancellation`);
    if (response.status === 404) {
      const code = errorOf(response.body);
      expect(code === "BOOKING_CANCELLATION_NOT_FOUND", `404 with ${code}`);
      return "no cancellation yet";
    }
    okOrThrow(response, "cancellation");
    const data = dataOf(response.body);
    expect(typeof data.status === "string", "status is not a string");
    expect(typeof data.orderStatus === "string", "orderStatus is not a string");
    expect(typeof data.refundStatus === "string", "refundStatus is not a string");
    capture("order-cancellation", data);
    return `${data.status} / ${data.refundStatus}`;
  });
}

const failures = results.filter((result) => !result.ok);
console.log("");
console.log(`=== ${results.length - failures.length}/${results.length} checks passed against ${base} ===`);
if (captureDir && failures.length === 0) {
  console.log(`Fixtures refreshed in ${captureDir}`);
}
process.exitCode = failures.length > 0 ? 1 : 0;
