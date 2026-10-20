import { QR_OPEN_LEAD_MS } from "@/config/api";
import { fetchQrCredential, type TicketBatch } from "./ticket-service";
import type { TicketDto } from "@/types/ticket";
import { saveWallet, type WalletQrKey } from "@/lib/tickets/offline-wallet";

/** A valid ticket of a session still on, whose QR code is open now or will be shortly. */
function hasOpenQr(ticket: TicketDto, now: number): boolean {
  if (ticket.status !== "VALID") return false;
  if (ticket.session.status === "CANCELLED" || ticket.event.status === "CANCELLED") return false;
  return Date.parse(ticket.session.starts_at) - QR_OPEN_LEAD_MS <= now && Date.parse(ticket.session.ends_at) > now;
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
      stepSeconds: credential.step_seconds ?? 30,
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
