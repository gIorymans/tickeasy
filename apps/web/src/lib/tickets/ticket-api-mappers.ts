import type { EventStatus, LocalizedTextDto } from "@/types/catalog";
import type { QrCredentialDto, SessionStatus, TicketDetailDto, TicketDto, TicketStatus } from "@/types/ticket";
import type { ApiLocalizedText, ApiQrCredential, ApiTicketDetail, ApiTicketStatus, ApiTicketSummary } from "@/types/ticket-api";

/** A name the services store in one language, shown the same in both. */
function sameText(value: string): LocalizedTextDto {
  return { vi: value, en: value };
}

/**
 * A ticket being cancelled can no longer be scanned (ticketing-service.md 3.1), which is how the
 * QR credential reports it too, so it reads as voided.
 */
function toTicketStatus(status: ApiTicketStatus): TicketStatus {
  return status === "CANCELLATION_PENDING" ? "VOIDED" : status;
}

/** Session state as Catalog names it; a value the UI does not know reads as unknown (null), never as a guess. */
function toSessionStatus(status: string | null): SessionStatus | null {
  return status === "SCHEDULED" || status === "CANCELLED" || status === "COMPLETED" ? status : null;
}

/** Catalog text with the Vietnamese one standing in for a missing English one. */
function toLocalized(text: ApiLocalizedText): LocalizedTextDto {
  return { vi: text.vi, en: text.en ?? text.vi };
}

function toNullableLocalized(text: ApiLocalizedText | null): LocalizedTextDto | null {
  return text && toLocalized(text);
}

const EVENT_STATUSES: readonly EventStatus[] = [
  "DRAFT",
  "PENDING_APPROVAL",
  "APPROVED",
  "REJECTED",
  "PUBLISHED",
  "COMPLETED",
  "CANCELLED",
];

/** Event status as Catalog names it; a value the UI does not know reads as unknown (null). */
function toEventStatus(status: string | null): EventStatus | null {
  return EVENT_STATUSES.find((known) => known === status) ?? null;
}

export function toTicketDto(ticket: ApiTicketSummary): TicketDto {
  return {
    id: ticket.id,
    order_id: ticket.orderId,
    status: toTicketStatus(ticket.status),
    ticket_class_name: sameText(ticket.ticketClassName),
    // Ticketing sends one full seat label (e.g. "A1") and no zone, so the label is shown as the seat.
    zone_name: null,
    seat_row: null,
    seat_number: ticket.seatLabel,
    checked_in_at: ticket.checkedInAt,
    refund: null,
    event: {
      id: ticket.eventId,
      slug: ticket.eventSlug,
      name: toNullableLocalized(ticket.eventName) ?? sameText(""),
      status: toEventStatus(ticket.eventStatus),
      venue_name: toNullableLocalized(ticket.venueName),
      city_name: toNullableLocalized(ticket.cityName),
    },
    session: {
      id: ticket.sessionId,
      starts_at: ticket.sessionStartsAt,
      ends_at: ticket.sessionEndsAt,
      status: toSessionStatus(ticket.sessionStatus),
      checkin_closes_at: ticket.checkinClosesAt,
    },
    schedule_change: null,
  };
}

export function toTicketDetailDto(ticket: ApiTicketDetail): TicketDetailDto {
  const base = toTicketDto(ticket);
  const location = ticket.venueLocation;
  return {
    ...base,
    event: {
      ...base.event,
      venue_address: toNullableLocalized(ticket.venueAddress),
      venue_location: location && { type: "Point", coordinates: [location.lng, location.lat] },
    },
    session: { ...base.session, checkin_opens_at: ticket.checkinOpensAt, checkin_closes_at: ticket.checkinClosesAt },
    gate_name: null,
    entry_instructions: null,
    recipient: { name: ticket.recipient.name, phone: ticket.recipient.phone },
    refund_policy: null,
  };
}

export function toQrCredentialDto(credential: ApiQrCredential): QrCredentialDto {
  return {
    qr_state: credential.qrState,
    qr_key: credential.qrKey,
    step_seconds: credential.stepSeconds,
    valid_until: credential.validUntil,
    available_at: credential.availableAt,
    checked_in_at: credential.checkedInAt,
  };
}
