import fs from "node:fs";
import path from "node:path";
import type { APIRequestContext } from "@playwright/test";
import { createBffContext } from "./auth";

/**
 * End-to-end test data of the buyer purchase flow (D2): a saleable `e2e-*` event approved through
 * the real Catalog review queue, and a PAID order created through Booking and the dev fake payment
 * provider. Everything goes through the Gateway/BFF APIs, so the helper needs no UI and can be
 * reused by C1, C2, C3 and C5.
 *
 * Requires `npm run e2e:seed-accounts` once (the five `e2e.*@tickeasy.test` accounts and their
 * storageState in `e2e/.auth/`) and the dev infrastructure (Kafka, Booking, Payment, Ticketing)
 * running. All data is `e2e-` prefixed and safe for `npm run e2e:cleanup`.
 */

const AUTH_DIR = path.resolve(__dirname, "..", ".auth");
export const ORG_MANAGER_AUTH = path.join(AUTH_DIR, "org-manager.json");
export const ADMIN_AUTH = path.join(AUTH_DIR, "admin.json");
export const BUYER_AUTH = path.join(AUTH_DIR, "buyer.json");

const ENV_E2E_PATH = path.resolve(__dirname, "..", ".env.e2e");
const GATEWAY = "/api/dev-gateway/api/v1";
const FAKE_PROVIDER_RESULTS = "/api/dev/fake-provider/payment-results";

const TINY_PNG_BUFFER = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6e8AAAAASUVORK5CYII=",
  "base64",
);

export const E2E_TICKET_PRICE = 250_000;
export const E2E_MAX_TICKETS_PER_ACCOUNT = 4;
export const E2E_RECIPIENT_PHONE = "0901234567";

export interface E2eEnv {
  buyerEmail: string;
  buyerPassword: string;
  orgManagerEmail: string;
  orgManagerPassword: string;
  adminEmail: string;
  adminPassword: string;
}

/** Reads the buyer/org/admin identities of `e2e/.env.e2e` (never committed). */
export function loadE2eEnv(): E2eEnv {
  const values: Record<string, string> = {};
  if (fs.existsSync(ENV_E2E_PATH)) {
    for (const line of fs.readFileSync(ENV_E2E_PATH, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq <= 0) continue;
      let value = trimmed.slice(eq + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      values[trimmed.slice(0, eq).trim()] = value;
    }
  }
  const env = { ...values, ...Object.fromEntries(Object.entries(process.env).filter(([, value]) => value)) };
  const required = (key: string) => {
    const value = env[key]?.trim();
    if (!value) {
      throw new Error(`[e2e] Missing ${key} in apps/web/e2e/.env.e2e; run npm run e2e:seed-accounts.`);
    }
    return value;
  };
  return {
    buyerEmail: required("E2E_BUYER_EMAIL"),
    buyerPassword: required("E2E_BUYER_PASSWORD"),
    orgManagerEmail: required("E2E_ORG_MANAGER_EMAIL"),
    orgManagerPassword: required("E2E_ORG_MANAGER_PASSWORD"),
    adminEmail: required("E2E_ADMIN_EMAIL"),
    adminPassword: required("E2E_ADMIN_PASSWORD"),
  };
}

/**
 * Ensures an APIRequestContext has a live session cookie, refreshing or signing in again if the
 * saved storageState access token expired or was rotated by an earlier test.
 */
export async function ensureFreshBffSession(
  api: APIRequestContext,
  email: string,
  password: string,
): Promise<void> {
  const probe = await api.get("/api/identity/accounts/me");
  if (probe.status() === 200) return;

  const refreshed = await api.post("/api/identity/sessions/refresh");
  if (refreshed.status() === 200) return;

  const signedIn = await api.post("/api/identity/sessions", {
    data: { email, password },
  });
  if (signedIn.status() !== 200) {
    throw new Error(`[e2e] Re-login for ${email} answered ${signedIn.status()}: ${await signedIn.text()}`);
  }
}

export function uniqueSuffix(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function readJson<T>(response: Awaited<ReturnType<APIRequestContext["get"]>>): Promise<T> {
  return (await response.json()) as T;
}

export interface SaleableEvent {
  eventId: string;
  eventName: string;
  slug: string;
  sessionId: string;
  ticketTypeId: string;
  sessionStartsAt: string;
  price: number;
}

/** First active category, needed to create a draft event. */
async function getFirstCategoryId(api: APIRequestContext): Promise<string> {
  const res = await api.get(`${GATEWAY}/categories`);
  if (res.status() !== 200) {
    throw new Error(`[e2e] GET /categories answered ${res.status()}: ${await res.text()}`);
  }
  const body = await readJson<{ data?: { id: string }[] }>(res);
  const id = body.data?.[0]?.id;
  if (!id) throw new Error("[e2e] No active categories returned by /api/v1/categories");
  return id;
}

export interface RefundPolicyInput {
  type: "NON_REFUNDABLE" | "TIERED";
  tiers: { minHoursBeforeSession: number; refundRateBp: number }[];
}

/**
 * Creates an approved, on-sale event with one future session, one GA ticket type and a sale window
 * already open, so a buyer can purchase right away.
 */
export async function createSaleableEvent(
  orgApi: APIRequestContext,
  adminApi: APIRequestContext,
  tag: string,
  options: { maxTicketsPerAccount?: number; price?: number; refundPolicy?: RefundPolicyInput } = {},
): Promise<SaleableEvent> {
  const price = options.price ?? E2E_TICKET_PRICE;
  const maxTicketsPerAccount = options.maxTicketsPerAccount ?? E2E_MAX_TICKETS_PER_ACCOUNT;
  const categoryId = await getFirstCategoryId(orgApi);
  const suffix = uniqueSuffix();
  const eventName = `e2e-${tag}-${suffix}`;

  const createRes = await orgApi.post(`${GATEWAY}/organizations/current/events`, {
    data: {
      contentLocale: "vi",
      name: { vi: eventName, en: eventName },
      categoryId,
      venue: {
        name: { vi: "Nhà hát E2E", en: "E2E Theater" },
        city: { code: "HUE", name: { vi: "TP. Huế", en: "Hue" } },
        address: { vi: "01 Lê Lợi, TP. Huế", en: "01 Le Loi, Hue" },
        location: { type: "Point", coordinates: [107.5909, 16.4637] },
        maxCapacity: 200,
      },
      description: { vi: "<p>Sự kiện kiểm thử mua vé E2E</p>", en: "<p>E2E purchase event</p>" },
      rules: { vi: "Không mang đồ ăn bên ngoài", en: "No outside food" },
      faqs: [],
    },
  });
  if (createRes.status() !== 201) {
    throw new Error(`[e2e] Create event answered ${createRes.status()}: ${await createRes.text()}`);
  }
  const created = (await readJson<{ data?: { id?: string; slug?: string } }>(createRes)).data;
  const eventId = created?.id;
  const slug = created?.slug;
  if (!eventId || !slug) throw new Error("[e2e] Create event response has no id/slug");
  const eventBase = `${GATEWAY}/organizations/current/events/${encodeURIComponent(eventId)}`;

  try {
    const bannerRes = await orgApi.put(`${eventBase}/banner`, {
      multipart: { file: { name: "e2e-banner.png", mimeType: "image/png", buffer: TINY_PNG_BUFFER } },
    });
    if (bannerRes.status() !== 200) {
      throw new Error(`[e2e] Upload banner answered ${bannerRes.status()}: ${await bannerRes.text()}`);
    }

    const now = Date.now();
    const saleStartAt = new Date(now - 60 * 60 * 1000).toISOString();
    const saleEndAt = new Date(now + 28 * 24 * 3600 * 1000).toISOString();
    const sessionStartsAt = new Date(now + 7 * 24 * 3600 * 1000).toISOString();
    const sessionEndsAt = new Date(now + 7 * 24 * 3600 * 1000 + 2 * 3600 * 1000).toISOString();

    const sessionRes = await orgApi.post(`${eventBase}/sessions`, {
      data: {
        startsAt: sessionStartsAt,
        endsAt: sessionEndsAt,
        checkinOpensAt: new Date(now + 7 * 24 * 3600 * 1000 - 3600 * 1000).toISOString(),
        checkinClosesAt: new Date(now + 7 * 24 * 3600 * 1000 + 3600 * 1000).toISOString(),
      },
    });
    if (sessionRes.status() !== 201) {
      throw new Error(`[e2e] Create session answered ${sessionRes.status()}: ${await sessionRes.text()}`);
    }
    const sessionId = (await readJson<{ data?: { id?: string } }>(sessionRes)).data?.id;
    if (!sessionId) throw new Error("[e2e] Create session response has no id");

    const zoneId = `ga-e2e-${uniqueSuffix()}`;
    const zonesRes = await orgApi.put(`${eventBase}/custom-zones`, {
      data: { zones: [{ id: zoneId, name: "Khu E2E", color: "#2563EB", capacity: 100 }] },
    });
    if (zonesRes.status() !== 200) {
      throw new Error(`[e2e] Save custom zones answered ${zonesRes.status()}: ${await zonesRes.text()}`);
    }

    const ticketRes = await orgApi.post(`${eventBase}/ticket-types`, {
      data: {
        name: { vi: "Vé E2E", en: "E2E Ticket" },
        price,
        totalQuantity: 100,
        seatType: "GA",
        zones: [zoneId],
      },
    });
    if (ticketRes.status() !== 201) {
      throw new Error(`[e2e] Create ticket type answered ${ticketRes.status()}: ${await ticketRes.text()}`);
    }
    const ticketTypeId = (await readJson<{ data?: { id?: string } }>(ticketRes)).data?.id;
    if (!ticketTypeId) throw new Error("[e2e] Create ticket type response has no id");

    const policyRes = await orgApi.put(`${eventBase}/sales-policy`, {
      data: {
        maxTicketsPerAccount,
        waitingRoomEnabled: false,
        recipientIdentityRequired: false,
        saleStartAt,
        saleEndAt,
      },
    });
    if (policyRes.status() !== 200) {
      throw new Error(`[e2e] Save sales policy answered ${policyRes.status()}: ${await policyRes.text()}`);
    }

    const refundRes = await orgApi.put(`${eventBase}/refund-policy`, {
      data: options.refundPolicy ?? { type: "NON_REFUNDABLE", tiers: [] },
    });
    if (refundRes.status() !== 200) {
      throw new Error(`[e2e] Save refund policy answered ${refundRes.status()}: ${await refundRes.text()}`);
    }

    await submitAndApproveEvent(orgApi, adminApi, eventId);

    return { eventId, eventName, slug, sessionId, ticketTypeId, sessionStartsAt, price };
  } catch (error) {
    await deleteDraftEventQuietly(orgApi, eventId);
    throw error;
  }
}

/** Submits a ready draft and walks the real review queue: admin claims, then approves. */
export async function submitAndApproveEvent(
  orgApi: APIRequestContext,
  adminApi: APIRequestContext,
  eventId: string,
): Promise<void> {
  const submitRes = await orgApi.post(
    `${GATEWAY}/organizations/current/events/${encodeURIComponent(eventId)}/submissions`,
  );
  if (submitRes.status() !== 200) {
    throw new Error(`[e2e] Submit event answered ${submitRes.status()}: ${await submitRes.text()}`);
  }
  const claimRes = await adminApi.post(
    `${GATEWAY}/admin/event-submissions/${encodeURIComponent(eventId)}/claim`,
  );
  if (claimRes.status() !== 200) {
    throw new Error(`[e2e] Claim event submission answered ${claimRes.status()}: ${await claimRes.text()}`);
  }
  const approveRes = await adminApi.post(
    `${GATEWAY}/admin/event-submissions/${encodeURIComponent(eventId)}/approve`,
    { data: { reviewNote: "e2e auto-approve" } },
  );
  if (approveRes.status() !== 200) {
    throw new Error(`[e2e] Approve event answered ${approveRes.status()}: ${await approveRes.text()}`);
  }
}

/**
 * Waits until Booking's read model serves the approved event (the EVENT_APPROVED snapshot travels
 * through Kafka) and the event is on sale for the buyer.
 */
export async function waitForOnSale(
  buyerApi: APIRequestContext,
  sessionId: string,
  timeoutMs = 120_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  let lastStatus = "";
  while (Date.now() < deadline) {
    const res = await buyerApi.get(
      `${GATEWAY}/event-sessions/${encodeURIComponent(sessionId)}/booking-context`,
    );
    if (res.status() === 200) {
      const body = await readJson<{ data?: { onSale?: boolean; unavailableCode?: string | null } }>(res);
      if (body.data?.onSale) return;
      lastStatus = `200 onSale=false (${body.data?.unavailableCode ?? "no code"})`;
    } else {
      lastStatus = `${res.status()} ${await res.text()}`;
    }
    await sleep(500);
  }
  throw new Error(`[e2e] Session ${sessionId} was not on sale within ${timeoutMs}ms; last answer: ${lastStatus}`);
}

export interface CreatedOrder {
  orderId: string;
  reservationId: string;
  paymentTransactionId: string;
}

/** Holds one GA ticket of the session (through the real Booking API). */
export async function holdTicket(
  buyerApi: APIRequestContext,
  event: SaleableEvent,
  quantity = 1,
): Promise<string> {
  const res = await buyerApi.post(`${GATEWAY}/reservations`, {
    data: {
      sessionId: event.sessionId,
      seatIds: [],
      gaItems: [{ ticketTypeId: event.ticketTypeId, quantity }],
    },
  });
  if (res.status() !== 201) {
    throw new Error(`[e2e] Create reservation answered ${res.status()}: ${await res.text()}`);
  }
  const reservationId = (await readJson<{ data?: { reservationId?: string } }>(res)).data?.reservationId;
  if (!reservationId) throw new Error("[e2e] Reservation response has no reservationId");
  return reservationId;
}

/** Saves the ticket recipient and reads the gateway-priced total of the hold. */
export async function prepareCheckout(
  buyerApi: APIRequestContext,
  reservationId: string,
  buyerEmail: string,
): Promise<number> {
  const recipientRes = await buyerApi.put(
    `${GATEWAY}/reservations/${encodeURIComponent(reservationId)}/recipient`,
    {
      data: {
        fullName: "E2E Buyer",
        email: buyerEmail,
        phone: E2E_RECIPIENT_PHONE,
        identityNumber: null,
      },
    },
  );
  if (recipientRes.status() !== 200) {
    throw new Error(`[e2e] Save recipient answered ${recipientRes.status()}: ${await recipientRes.text()}`);
  }
  const checkoutRes = await buyerApi.get(`${GATEWAY}/reservations/${encodeURIComponent(reservationId)}/checkout`);
  if (checkoutRes.status() !== 200) {
    throw new Error(`[e2e] Read checkout answered ${checkoutRes.status()}: ${await checkoutRes.text()}`);
  }
  const body = await readJson<{ data?: { totalAmount?: number } }>(checkoutRes);
  const total = body.data?.totalAmount;
  if (typeof total !== "number") throw new Error("[e2e] Checkout response has no totalAmount");
  return total;
}

/** Code of the active `FAKE_PROVIDER` method, e.g. `FAKE_WALLET`. */
export async function findFakePaymentMethod(buyerApi: APIRequestContext): Promise<string> {
  const res = await buyerApi.get(`${GATEWAY}/payment-methods`);
  if (res.status() !== 200) {
    throw new Error(`[e2e] List payment methods answered ${res.status()}: ${await res.text()}`);
  }
  const body = await readJson<{
    data?: { code: string; provider: string; isActive: boolean }[];
  }>(res);
  const method = body.data?.find((item) => item.provider === "FAKE_PROVIDER" && item.isActive);
  if (!method) throw new Error("[e2e] No active FAKE_PROVIDER payment method in the dev database");
  return method.code;
}

/** Creates the order and opens its payment session; both requests carry idempotency keys. */
export async function createOrderAndSession(
  buyerApi: APIRequestContext,
  reservationId: string,
  payableAmount: number,
  methodCode: string,
): Promise<CreatedOrder> {
  const key = `e2e-order-${uniqueSuffix()}`;
  const orderRes = await buyerApi.post(`${GATEWAY}/orders`, {
    headers: { "Idempotency-Key": key },
    data: { reservationId, expectedPayableAmount: payableAmount },
  });
  if (orderRes.status() !== 201) {
    throw new Error(`[e2e] Create order answered ${orderRes.status()}: ${await orderRes.text()}`);
  }
  const orderId = (await readJson<{ data?: { orderId?: string } }>(orderRes)).data?.orderId;
  if (!orderId) throw new Error("[e2e] Create order response has no orderId");

  const sessionRes = await buyerApi.post(
    `${GATEWAY}/orders/${encodeURIComponent(orderId)}/payment-sessions`,
    {
      headers: { "Idempotency-Key": `${key}:${methodCode}` },
      data: { methodCode },
    },
  );
  if (sessionRes.status() !== 201) {
    throw new Error(`[e2e] Create payment session answered ${sessionRes.status()}: ${await sessionRes.text()}`);
  }
  const transactionId = (await readJson<{ data?: { paymentTransactionId?: string } }>(sessionRes)).data
    ?.paymentTransactionId;
  if (!transactionId) throw new Error("[e2e] Payment session response has no paymentTransactionId");
  return { orderId, reservationId, paymentTransactionId: transactionId };
}

/** Plays the fake provider gateway callback through the same-origin dev bridge. */
export async function payThroughFakeProvider(
  bffApi: APIRequestContext,
  paymentTransactionId: string,
): Promise<void> {
  const res = await bffApi.post(FAKE_PROVIDER_RESULTS, {
    data: {
      paymentTransactionId,
      result: "SUCCESS",
      failureReason: null,
      invalidSignature: false,
    },
  });
  if (res.status() !== 200) {
    throw new Error(`[e2e] Fake provider callback answered ${res.status()}: ${await res.text()}`);
  }
}

/** Polls the order until it is PAID and waits until Ticketing has issued its tickets. */
export async function waitForPaidOrder(
  buyerApi: APIRequestContext,
  orderId: string,
  options: { expectedTicketCount?: number; timeoutMs?: number } = {},
): Promise<{ status: string; ticketIds: string[] }> {
  const expectedCount = options.expectedTicketCount ?? 1;
  const timeoutMs = options.timeoutMs ?? 60_000;
  const deadline = Date.now() + timeoutMs;
  let lastStatus = "";
  let paid = false;
  let ticketIds: string[] = [];

  while (Date.now() < deadline && !paid) {
    const res = await buyerApi.get(`${GATEWAY}/orders/${encodeURIComponent(orderId)}`);
    if (res.status() === 200) {
      const body = await readJson<{
        data?: { status?: string; items?: { ticketId?: string | null }[] };
      }>(res);
      lastStatus = body.data?.status ?? "";
      if (lastStatus === "PAID") {
        paid = true;
        ticketIds = (body.data?.items ?? [])
          .map((item) => item.ticketId)
          .filter((id): id is string => Boolean(id));
        break;
      }
    } else {
      lastStatus = `${res.status()} ${await res.text()}`;
    }
    await sleep(500);
  }
  if (!paid) {
    throw new Error(`[e2e] Order ${orderId} was not PAID within ${timeoutMs}ms; last status: ${lastStatus}`);
  }

  // Ticketing issues tickets asynchronously over Kafka after Payment marks the order PAID.
  while (ticketIds.length < expectedCount && Date.now() < deadline) {
    const ticketsRes = await buyerApi.get(`${GATEWAY}/accounts/me/tickets?timeframe=UPCOMING&size=100`);
    if (ticketsRes.status() === 200) {
      const body = await readJson<{
        data?: { content?: { id?: string; orderId?: string }[] };
      }>(ticketsRes);
      const issued = (body.data?.content ?? [])
        .filter((item) => item.orderId === orderId && Boolean(item.id))
        .map((item) => item.id as string);
      if (issued.length >= expectedCount) {
        ticketIds = issued;
        break;
      }
    }
    await sleep(500);
  }

  return { status: "PAID", ticketIds };
}

export interface PaidOrder {
  orderId: string;
  reservationId: string;
  paymentTransactionId: string;
  ticketIds: string[];
  payableAmount: number;
}

/** Runs hold -> checkout recipient -> order -> fake provider payment for an approved event. */
export async function createPaidOrder(
  buyerApi: APIRequestContext,
  event: SaleableEvent,
  buyerEmail: string,
  options: { quantity?: number; bffApi?: APIRequestContext } = {},
): Promise<PaidOrder> {
  const quantity = options.quantity ?? 1;
  await waitForOnSale(buyerApi, event.sessionId);
  const reservationId = await holdTicket(buyerApi, event, quantity);
  const payableAmount = await prepareCheckout(buyerApi, reservationId, buyerEmail);
  const methodCode = await findFakePaymentMethod(buyerApi);
  const order = await createOrderAndSession(buyerApi, reservationId, payableAmount, methodCode);
  await payThroughFakeProvider(options.bffApi ?? buyerApi, order.paymentTransactionId);
  const { ticketIds } = await waitForPaidOrder(buyerApi, order.orderId, {
    expectedTicketCount: quantity,
  });
  return { ...order, ticketIds, payableAmount };
}

export interface EventWithPaidOrder extends PaidOrder {
  eventId: string;
  eventName: string;
  slug: string;
  sessionId: string;
  ticketTypeId: string;
  sessionStartsAt: string;
  price: number;
  buyerEmail: string;
}

/**
 * Creates an approved event and pays one ticket for it; opens the org/admin/buyer API contexts
 * itself and disposes them before returning. Used by specs that need a paid order as a fixture.
 */
export async function createEventWithPaidOrder(
  baseURL: string,
  tag: string,
  options: {
    maxTicketsPerAccount?: number;
    price?: number;
    quantity?: number;
    refundPolicy?: RefundPolicyInput;
    /** Storage state of the org-manager that creates the event (defaults to the fixed E2E one). */
    orgAuthState?: string;
  } = {},
): Promise<EventWithPaidOrder> {
  const env = loadE2eEnv();
  const orgApi = await createBffContext(baseURL, options.orgAuthState ?? ORG_MANAGER_AUTH);
  const adminApi = await createBffContext(baseURL, ADMIN_AUTH);
  const buyerApi = await createBffContext(baseURL, BUYER_AUTH);
  try {
    await ensureFreshBffSession(orgApi, env.orgManagerEmail, env.orgManagerPassword);
    await ensureFreshBffSession(adminApi, env.adminEmail, env.adminPassword);
    await ensureFreshBffSession(buyerApi, env.buyerEmail, env.buyerPassword);
    const event = await createSaleableEvent(orgApi, adminApi, tag, {
      maxTicketsPerAccount: options.maxTicketsPerAccount,
      price: options.price,
      refundPolicy: options.refundPolicy,
    });
    const paid = await createPaidOrder(buyerApi, event, env.buyerEmail, {
      quantity: options.quantity,
      bffApi: buyerApi,
    });
    return { ...paid, ...event, buyerEmail: env.buyerEmail };
  } finally {
    await orgApi.dispose();
    await adminApi.dispose();
    await buyerApi.dispose();
  }
}

/** Best-effort delete/cleanup of a draft event created by the helper. */
export async function deleteDraftEventQuietly(
  api: APIRequestContext,
  eventId: string,
): Promise<void> {
  await api
    .delete(`${GATEWAY}/organizations/current/events/${encodeURIComponent(eventId)}`)
    .catch(() => undefined);
}
