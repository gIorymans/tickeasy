import { QR_DEFAULT_STEP_SECONDS } from "@/config/api";
import type { AppLocale } from "@/i18n/routing";
import { toRefundPolicy } from "@/services/event-detail-service";
import type { QrCredentialDto, TicketDetail, TicketDetailDto, TicketDisplayStatus, TicketDto } from "@/types/ticket";
import type { WalletQrKey } from "./offline-wallet";
import { groupTickets, qrOpensAt } from "./ticket-groups";

/**
 * Localizes one ticket for the detail screen. A ticket known only from the saved list (offline)
 * has its detail-only fields set to null.
 * @param detail full detail, or null when only the list line is known
 * @returns null when the list line cannot be grouped (never for a well-formed ticket)
 */
export function toTicketDetail(ticket: TicketDto, detail: TicketDetailDto | null, locale: AppLocale): TicketDetail | null {
  const group = groupTickets([ticket], locale, "asc")[0];
  const localized = group?.tickets[0];
  if (!group || !localized) return null;
  const [longitude, latitude] = detail?.event.venue_location?.coordinates ?? [];

  return {
    group,
    ticket: localized,
    isComplete: detail !== null,
    venueAddress: detail?.event.venue_address?.[locale] ?? null,
    venueLocation: latitude !== undefined && longitude !== undefined ? { latitude, longitude } : null,
    checkinOpensAt: detail?.session.checkin_opens_at ?? null,
    checkinClosesAt: detail?.session.checkin_closes_at ?? null,
    gateName: detail?.gate_name?.[locale] ?? null,
    entryInstructions: detail?.entry_instructions?.[locale] ?? null,
    recipient: detail?.recipient ?? null,
    refundPolicy: detail?.refund_policy ? toRefundPolicy(detail.refund_policy) : null,
  };
}

/** Key the device signs QR codes with, wherever it was read from. Sensitive: never logged. */
export interface ActiveQrKey {
  qrKey: string;
  stepSeconds: number;
  /** UTC ISO 8601, `checkinClosesAt`: no code is shown after it. */
  validUntil: string;
  /** Gateway clock minus browser clock when the key was read. */
  clockOffsetMs: number;
}

/** What the QR frame of the detail screen shows (DESIGN.md Khung QR động). */
export type TicketQrState =
  | { kind: "active"; key: ActiveQrKey }
  /** @property availableAt UTC ISO 8601 or epoch milliseconds the code opens. */
  | { kind: "locked"; availableAt: string | number }
  | { kind: "used"; checkedInAt: string | null }
  | { kind: "expired" }
  /** `isRefunded`: "Đã hoàn tiền" once the refund reached MoMo, "Đã hủy" before. */
  | { kind: "voided"; isRefunded: boolean }
  /** Offline, the QR window is open, but this device never saved the key of the ticket. */
  | { kind: "missingKey" };

function voidedState(ticket: TicketDto): TicketQrState {
  return { kind: "voided", isRefunded: ticket.refund?.status === "SUCCESS" };
}

/**
 * QR state the gateway decided (dynamic-qr-flow.md 1.1). An `ACTIVE` key past its `validUntil`
 * reads as expired.
 * @param now gateway time, epoch milliseconds
 */
export function qrStateFromCredential(
  credential: QrCredentialDto,
  clockOffsetMs: number,
  ticket: TicketDto,
  now: number,
): TicketQrState {
  switch (credential.qr_state) {
    case "ACTIVE": {
      const { qr_key: qrKey, valid_until: validUntil } = credential;
      if (!qrKey || !validUntil || Date.parse(validUntil) <= now) return { kind: "expired" };
      return {
        kind: "active",
        key: { qrKey, validUntil, clockOffsetMs, stepSeconds: credential.step_seconds ?? QR_DEFAULT_STEP_SECONDS },
      };
    }
    case "LOCKED":
      return { kind: "locked", availableAt: credential.available_at ?? Date.parse(ticket.session.starts_at) };
    case "USED":
      return { kind: "used", checkedInAt: credential.checked_in_at ?? ticket.checked_in_at };
    case "VOIDED":
      return voidedState(ticket);
    case "EXPIRED":
      return { kind: "expired" };
  }
}

/**
 * QR state without the gateway (dynamic-qr-flow.md 1.2, offline branch): the saved ticket decides
 * used or voided, then the saved key shows the code until `validUntil`; without a key the time
 * window tells locked, expired, or that the key was never saved here.
 * @param closesAt check-in closing instant (detail or list line), else the session end
 * @param now gateway time, epoch milliseconds
 */
export function qrStateOffline(
  savedKey: WalletQrKey | null,
  ticket: TicketDto,
  closesAt: string,
  now: number,
): TicketQrState {
  if (ticket.status === "VOIDED") return voidedState(ticket);
  if (ticket.status === "CHECKED_IN") return { kind: "used", checkedInAt: ticket.checked_in_at };
  if (savedKey && Date.parse(savedKey.validUntil) > now) {
    const { qrKey, stepSeconds, validUntil, clockOffsetMs } = savedKey;
    return { kind: "active", key: { qrKey, stepSeconds, validUntil, clockOffsetMs } };
  }
  const opensAt = qrOpensAt({ session: { startsAt: ticket.session.starts_at } });
  if (now < opensAt) return { kind: "locked", availableAt: opensAt };
  if (Date.parse(closesAt) <= now) return { kind: "expired" };
  return { kind: "missingKey" };
}

/** Status tag shown with a QR state (DESIGN.md Khung QR động); null while a code is shown or missing. */
export function qrStateTag(state: TicketQrState): TicketDisplayStatus | null {
  switch (state.kind) {
    case "locked":
      return "locked";
    case "used":
      return "used";
    case "expired":
      return "expired";
    case "voided":
      return state.isRefunded ? "refunded" : "cancelled";
    case "active":
    case "missingKey":
      return null;
  }
}
