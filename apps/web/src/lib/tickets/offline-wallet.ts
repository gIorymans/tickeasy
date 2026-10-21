import { clear, createStore, del, entries, get, set, setMany, type UseStore } from "idb-keyval";
import type { TicketDetailDto, TicketDto } from "@/types/ticket";

// Offline ticket wallet (dynamic-qr-flow.md 1.2): the upcoming tickets and the QR keys of the
// tickets whose QR code is open, kept in IndexedDB so "Vé của tôi" and the QR code still open at a
// venue without network. Everything is removed on sign-out (dynamic-qr-flow.md 2.3).

const DATABASE_NAME = "tickeasy-ticket-wallet";
const STORE_NAME = "wallet";
const SNAPSHOT_KEY = "upcoming-tickets";
const QR_KEY_PREFIX = "qr:";
const DETAIL_KEY_PREFIX = "detail:";

/** Caches of public/sw.js holding the ticket pages and their assets; dropped with the wallet. */
export const TICKET_PAGE_CACHES = ["tickeasy-ticket-pages", "tickeasy-ticket-assets"] as const;

let store: UseStore | null = null;

function walletStore(): UseStore {
  store ??= createStore(DATABASE_NAME, STORE_NAME);
  return store;
}

/** Upcoming tickets as last read from the gateway. */
export interface WalletSnapshot {
  tickets: TicketDto[];
  clockOffsetMs: number;
  /** Epoch milliseconds (browser clock) when the list was saved. */
  savedAt: number;
}

/**
 * QR key of one ticket, saved while its QR state is `ACTIVE`. Sensitive: never logged.
 * Read by the ticket detail screen (TASK 12) to sign QR codes offline.
 */
export interface WalletQrKey {
  ticketId: string;
  qrKey: string;
  stepSeconds: number;
  /** UTC ISO 8601: the key is no use after this instant (`checkinClosesAt`). */
  validUntil: string;
  /** Gateway clock minus browser clock when the key was read. */
  clockOffsetMs: number;
}

/** @throws DOMException when IndexedDB is not available (e.g. some private windows) */
export async function readWalletSnapshot(): Promise<WalletSnapshot | null> {
  return (await get<WalletSnapshot>(SNAPSHOT_KEY, walletStore())) ?? null;
}

/** Ticket id of a saved entry with the given prefix, or null for other entries. */
function ticketIdOf(key: string, prefix: string): string | null {
  return key.startsWith(prefix) ? key.slice(prefix.length) : null;
}

/**
 * Replaces the saved upcoming tickets, and the QR keys with the given ones: keys of tickets that
 * left the list or whose QR state is no longer `ACTIVE` are removed, and so are the saved details
 * of tickets no longer in the list.
 * @param keepKeyIds tickets whose saved key stays as it is (the gateway could not be asked this time)
 * @throws DOMException when IndexedDB is not available
 */
export async function saveWallet(params: {
  snapshot: WalletSnapshot;
  qrKeys: WalletQrKey[];
  keepKeyIds: ReadonlySet<string>;
}): Promise<void> {
  const { snapshot, qrKeys, keepKeyIds } = params;
  const target = walletStore();
  const freshIds = new Set(qrKeys.map((key) => key.ticketId));
  const listedIds = new Set(snapshot.tickets.map((ticket) => ticket.id));
  const saved = await entries<string, unknown>(target);
  const stale = saved
    .map(([key]) => key)
    .filter((key) => {
      const keyTicketId = ticketIdOf(key, QR_KEY_PREFIX);
      if (keyTicketId !== null) return !freshIds.has(keyTicketId) && !keepKeyIds.has(keyTicketId);
      const detailTicketId = ticketIdOf(key, DETAIL_KEY_PREFIX);
      return detailTicketId !== null && !listedIds.has(detailTicketId);
    });
  await setMany(
    [[SNAPSHOT_KEY, snapshot], ...qrKeys.map((key): [string, WalletQrKey] => [`${QR_KEY_PREFIX}${key.ticketId}`, key])],
    target,
  );
  await Promise.all(stale.map((key) => del(key, target)));
}

/** QR key saved for a ticket, or null. */
export async function readWalletQrKey(ticketId: string): Promise<WalletQrKey | null> {
  return (await get<WalletQrKey>(`${QR_KEY_PREFIX}${ticketId}`, walletStore())) ?? null;
}

/** Saves one QR key, e.g. when the ticket detail screen reads a fresh credential. */
export async function saveWalletQrKey(key: WalletQrKey): Promise<void> {
  await set(`${QR_KEY_PREFIX}${key.ticketId}`, key, walletStore());
}

/** Removes the QR key of a ticket that is no longer `ACTIVE`. */
export async function removeWalletQrKey(ticketId: string): Promise<void> {
  await del(`${QR_KEY_PREFIX}${ticketId}`, walletStore());
}

/**
 * Detail of one ticket as last read from the gateway, so the ticket detail screen shows the gate,
 * the recipient and the policy without network too.
 */
export interface WalletTicketDetail {
  detail: TicketDetailDto;
  clockOffsetMs: number;
  /** Epoch milliseconds (browser clock) when the detail was saved. */
  savedAt: number;
}

/** @throws DOMException when IndexedDB is not available */
export async function saveWalletTicketDetail(entry: WalletTicketDetail): Promise<void> {
  await set(`${DETAIL_KEY_PREFIX}${entry.detail.id}`, entry, walletStore());
}

/** Saved detail of a ticket, or null. */
export async function readWalletTicketDetail(ticketId: string): Promise<WalletTicketDetail | null> {
  return (await get<WalletTicketDetail>(`${DETAIL_KEY_PREFIX}${ticketId}`, walletStore())) ?? null;
}

/**
 * Removes every ticket, QR key and cached ticket page from this device, on sign-out or when the
 * session ended. Never blocks the sign-out: a storage that cannot be opened (e.g. disabled in a
 * private window) could not hold tickets either, so a failure is reported to the console, without
 * any ticket data, and the sign-out goes on.
 */
export async function clearOfflineWallet(): Promise<void> {
  if (typeof window === "undefined") return;
  const tasks: Promise<unknown>[] = [];
  if ("indexedDB" in window) tasks.push(clear(walletStore()));
  if ("caches" in window) tasks.push(...TICKET_PAGE_CACHES.map((name) => caches.delete(name)));
  const results = await Promise.allSettled(tasks);
  for (const result of results) {
    if (result.status === "rejected") console.error("Offline ticket wallet could not be cleared", result.reason);
  }
}
