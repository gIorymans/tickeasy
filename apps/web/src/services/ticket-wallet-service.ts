import { QR_DEFAULT_STEP_SECONDS, QR_OPEN_LEAD_MS } from "@/config/api";
import {
  fetchQrCredential,
  fetchTicketDetail,
  type QrCredentialResult,
  type TicketBatch,
  type TicketDetailResult,
} from "./ticket-service";
import type { TicketDetailDto, TicketDto } from "@/types/ticket";
import {
  readWalletQrKey,
  readWalletSnapshot,
  readWalletTicketDetail,
  removeWalletQrKey,
  saveWallet,
  saveWalletQrKey,
  saveWalletTicketDetail,
  type WalletQrKey,
} from "@/lib/tickets/offline-wallet";
import { checkinClosesAt } from "@/lib/tickets/ticket-groups";

/** A valid ticket whose QR code is open now: from 24 hours before the session until check-in closes. */
function hasOpenQr(ticket: TicketDto, now: number): boolean {
  if (ticket.status !== "VALID") return false;
  if (ticket.session.status === "CANCELLED" || ticket.event.status === "CANCELLED") return false;
  return Date.parse(ticket.session.starts_at) - QR_OPEN_LEAD_MS <= now && Date.parse(checkinClosesAt(ticket)) > now;
}

/**
 * Saves the upcoming tickets on this device and fetches the QR key of every ticket whose QR code
 * is open, so the buyer can show it at the gate without network (dynamic-qr-flow.md 2.2: the web
 * app loads the keys of upcoming tickets when "Vé của tôi" opens). Keys whose state is no longer
 * `ACTIVE` are removed.
 * @returns ids of the tickets that have a QR key on the device
 * @throws DOMException when IndexedDB is not available
 */
export async function syncOfflineWallet(batch: TicketBatch): Promise<string[]> {
  const now = Date.now() + batch.clockOffsetMs;
  const candidates = batch.tickets.filter((ticket) => hasOpenQr(ticket, now));
  const results = await Promise.allSettled(candidates.map((ticket) => fetchQrCredential(ticket.id)));

  const qrKeys: WalletQrKey[] = [];
  // A credential that could not be read this time (network blip) keeps the key saved earlier: the
  // ticket detail screen checks the state again before showing the code.
  const keepKeyIds = new Set<string>();
  results.forEach((result, index) => {
    const ticketId = candidates[index]?.id;
    if (!ticketId) return;
    if (result.status === "rejected") {
      keepKeyIds.add(ticketId);
      return;
    }
    const { credential, clockOffsetMs } = result.value;
    if (credential.qr_state !== "ACTIVE" || !credential.qr_key || !credential.valid_until) return;
    qrKeys.push({
      ticketId,
      qrKey: credential.qr_key,
      stepSeconds: credential.step_seconds ?? QR_DEFAULT_STEP_SECONDS,
      validUntil: credential.valid_until,
      clockOffsetMs,
    });
  });

  await saveWallet({
    snapshot: { tickets: batch.tickets, clockOffsetMs: batch.clockOffsetMs, savedAt: Date.now() },
    qrKeys,
    keepKeyIds,
  });
  return [...qrKeys.map((key) => key.ticketId), ...keepKeyIds];
}

/**
 * Runs a wallet write after a successful read. The device storage failing (e.g. disabled in a
 * private window) must not hide data the gateway just sent, so the failure is reported to the
 * console, without any ticket data or key, and the read result is kept.
 */
async function keepOnDevice(write: () => Promise<void>, what: string): Promise<void> {
  try {
    await write();
  } catch (error) {
    console.error(`${what} could not be saved on this device`, error instanceof Error ? error.name : "unknown");
  }
}

/**
 * Reads the QR state of a ticket and keeps the wallet in step (dynamic-qr-flow.md 1.2): the key is
 * saved while the state is `ACTIVE` and removed otherwise.
 * @throws ApiError like `fetchQrCredential`
 */
export async function refreshQrCredential(ticketId: string, signal?: AbortSignal): Promise<QrCredentialResult> {
  const result = await fetchQrCredential(ticketId, signal);
  const { credential, clockOffsetMs } = result;
  await keepOnDevice(async () => {
    if (credential.qr_state === "ACTIVE" && credential.qr_key && credential.valid_until) {
      await saveWalletQrKey({
        ticketId,
        qrKey: credential.qr_key,
        stepSeconds: credential.step_seconds ?? QR_DEFAULT_STEP_SECONDS,
        validUntil: credential.valid_until,
        clockOffsetMs,
      });
    } else {
      await removeWalletQrKey(ticketId);
    }
  }, "The QR key");
  return result;
}

/**
 * Reads the ticket detail and saves it on the device for offline use.
 * @throws ApiError like `fetchTicketDetail`
 */
export async function loadTicketDetail(ticketId: string, signal?: AbortSignal): Promise<TicketDetailResult> {
  const result = await fetchTicketDetail(ticketId, signal);
  await keepOnDevice(
    () => saveWalletTicketDetail({ detail: result.detail, clockOffsetMs: result.clockOffsetMs, savedAt: Date.now() }),
    "The ticket detail",
  );
  return result;
}

/** A ticket as saved on the device: its full detail, or only its line of the ticket list. */
export interface OfflineTicket {
  ticket: TicketDetailDto | TicketDto;
  isComplete: boolean;
  clockOffsetMs: number;
  /** Epoch milliseconds (browser clock) when it was saved. */
  savedAt: number;
}

function isTicketDetail(ticket: TicketDetailDto | TicketDto): ticket is TicketDetailDto {
  return "recipient" in ticket;
}

/** Narrows a ticket read from the wallet to its full detail, or null when only the list line is known. */
export function asTicketDetail(ticket: TicketDetailDto | TicketDto): TicketDetailDto | null {
  return isTicketDetail(ticket) ? ticket : null;
}

/**
 * The ticket as saved on this device: its detail when it was opened online before, otherwise its
 * line of the saved upcoming list.
 * @returns null when the device holds neither
 * @throws DOMException when IndexedDB is not available
 */
export async function readOfflineTicket(ticketId: string): Promise<OfflineTicket | null> {
  const saved = await readWalletTicketDetail(ticketId);
  if (saved) {
    return { ticket: saved.detail, isComplete: true, clockOffsetMs: saved.clockOffsetMs, savedAt: saved.savedAt };
  }
  const snapshot = await readWalletSnapshot();
  const listed = snapshot?.tickets.find((ticket) => ticket.id === ticketId);
  if (!snapshot || !listed) return null;
  return { ticket: listed, isComplete: false, clockOffsetMs: snapshot.clockOffsetMs, savedAt: snapshot.savedAt };
}

/** QR key saved on this device for a ticket, or null. */
export function readOfflineQrKey(ticketId: string): Promise<WalletQrKey | null> {
  return readWalletQrKey(ticketId);
}
