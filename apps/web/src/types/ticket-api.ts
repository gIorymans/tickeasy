// Payloads of the Ticketing endpoints as the services send them today (docs/09-apis/requests/
// ticketing/01 to 03; `TicketSummaryResponse`, `TicketDetailResponse`, `QrCredentialResponse`).
// They are camelCase and carry less than the screens show, so `lib/tickets/ticket-api-mappers.ts`
// turns them into the UI payloads of `types/ticket.ts`.

import type { SpringPageDto } from "@/lib/api/types";

/** Ticketing `LocalizedText`: `en` is null when Catalog has no English text. */
export interface ApiLocalizedText {
  vi: string;
  en: string | null;
}

/** Values of ticketing-service `tickets.status`. */
export type ApiTicketStatus = "VALID" | "CANCELLATION_PENDING" | "CHECKED_IN" | "VOIDED";

/** `?timeframe=` of `GET /api/v1/accounts/me/tickets`; the services only accept upper case. */
export type ApiTicketTimeframe = "UPCOMING" | "PAST";

/** One element of `data.content` of `GET /api/v1/accounts/me/tickets`. */
export interface ApiTicketSummary {
  id: string;
  orderId: string;
  eventId: string;
  /** Event display fields from Catalog; each is null when Catalog has no value. */
  eventName: ApiLocalizedText | null;
  eventSlug: string | null;
  /** Catalog `events.status`, for example `APPROVED` or `PUBLISHED`. */
  eventStatus: string | null;
  venueName: ApiLocalizedText | null;
  venueAddress: ApiLocalizedText | null;
  venueLocation: { lat: number; lng: number } | null;
  cityName: ApiLocalizedText | null;
  sessionId: string;
  ticketClassName: string;
  /** Full seat label such as `A1`; null for general admission. */
  seatLabel: string | null;
  status: ApiTicketStatus;
  /** UTC ISO 8601. */
  sessionStartsAt: string;
  sessionEndsAt: string;
  /** Values of catalog `event_sessions.status` (`SCHEDULED`, `CANCELLED`, `COMPLETED`); null when unknown. */
  sessionStatus: string | null;
  /**
   * Check-in window of the session, UTC ISO 8601. Null only from a Ticketing build that did not
   * send them in the list yet.
   */
  checkinOpensAt: string | null;
  checkinClosesAt: string | null;
  issuedAt: string;
  checkedInAt: string | null;
}

/** `data` of `GET /api/v1/accounts/me/tickets`: a page of tickets and the gateway clock. */
export type ApiTicketPage = SpringPageDto<ApiTicketSummary> & {
  /** Gateway clock when it answered, UTC ISO 8601. */
  serverTime: string;
};

/** `data` of `GET /api/v1/tickets/{ticketId}`. */
export interface ApiTicketDetail extends ApiTicketSummary {
  /** Gateway clock when it answered, UTC ISO 8601. */
  serverTime: string;
  orderItemId: string;
  checkinOpensAt: string;
  checkinClosesAt: string;
  recipient: { name: string | null; phone: string; email: string | null };
}

/** `data` of `GET /api/v1/tickets/{ticketId}/qr-credential`. */
export interface ApiQrCredential {
  ticketId: string;
  qrState: "ACTIVE" | "LOCKED" | "USED" | "VOIDED" | "EXPIRED";
  /** Only for `ACTIVE`. Sensitive: never logged. */
  qrKey?: string;
  stepSeconds?: number;
  validUntil?: string;
  availableAt?: string;
  checkedInAt?: string;
  /** Gateway clock, UTC ISO 8601; the only clock reference of this endpoint. */
  serverTime: string;
}
