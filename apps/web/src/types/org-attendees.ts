import type { LocalizedTextDto } from "./catalog";
import type { TicketStatus } from "./ticket";

/** Ticketing database states, including a cancellation awaiting its refund. */
export type AttendeeTicketStatus = TicketStatus | "CANCELLATION_PENDING";

/** Proposed FR17 Gateway projection; contact data must be masked before reaching the browser. */
export interface OrgAttendeeDto {
    id: string;
    order_id: string;
    session_id: string;
    customer_name: string | null;
    customer_phone_masked: string;
    customer_email_masked: string | null;
    ticket_class_id: string;
    ticket_class_name: LocalizedTextDto | null;
    zone_name: LocalizedTextDto | null;
    seat_label: string | null;
    status: AttendeeTicketStatus;
    checked_in_at: string | null;
}

export interface OrgAttendeeFilters {
    sessionId: string;
    ticketClassId: string;
    status: AttendeeTicketStatus | "";
    orderCode: string;
}

export interface OrgAttendeesData {
    tickets: OrgAttendeeDto[];
    ticket_classes: { id: string; name: LocalizedTextDto }[];
}
