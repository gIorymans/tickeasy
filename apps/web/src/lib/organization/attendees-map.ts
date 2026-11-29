import type { PaginationMeta } from "@/lib/api/types";
import type { AttendeeApi, AttendeePageApi } from "@/types/org-attendees-api";
import type {
  OrgAttendeeDto,
  OrgAttendeeFilters,
  OrgAttendeesData,
} from "@/types/org-attendees";

export const ATTENDEE_PAGE_SIZE = 50;

function localizedClassName(name: string | null) {
  return name ? { vi: name, en: name } : null;
}

export function toAttendee(row: AttendeeApi): OrgAttendeeDto {
  return {
    id: row.id,
    order_id: row.orderId,
    session_id: row.sessionId,
    customer_name: row.customerName,
    customer_phone_masked: row.customerPhoneMasked ?? "",
    customer_email_masked: row.customerEmailMasked,
    ticket_class_id: row.ticketClassName ?? "",
    ticket_class_name: localizedClassName(row.ticketClassName),
    zone_name: null,
    seat_label: row.seatLabel,
    status: row.status,
    checked_in_at: row.checkedInAt,
  };
}

export function toAttendeesData(page: AttendeePageApi): OrgAttendeesData {
  return {
    tickets: page.content.map(toAttendee),
    ticket_classes: page.ticketClasses.map((name) => ({
      id: name,
      name: { vi: name, en: name },
    })),
  };
}

export function toPaginationMeta(page: AttendeePageApi): PaginationMeta {
  return {
    total: page.totalElements,
    page: page.page + 1,
    page_size: page.size,
    has_next: page.page + 1 < page.totalPages,
  };
}

export function toAttendeeQuery(filters: OrgAttendeeFilters, page: number): string {
  const params = new URLSearchParams({
    page: String(page - 1),
    size: String(ATTENDEE_PAGE_SIZE),
  });
  if (filters.sessionId) params.set("sessionId", filters.sessionId);
  if (filters.ticketClassId) params.set("ticketClass", filters.ticketClassId);
  if (filters.status) params.set("status", filters.status);
  if (filters.orderCode.trim()) params.set("q", filters.orderCode.trim());
  return params.toString();
}

export function toExportBody(filters: OrgAttendeeFilters): string {
  return JSON.stringify({
    ...(filters.sessionId ? { sessionId: filters.sessionId } : {}),
    ...(filters.ticketClassId ? { ticketClass: filters.ticketClassId } : {}),
    ...(filters.status ? { status: filters.status } : {}),
    ...(filters.orderCode.trim() ? { q: filters.orderCode.trim() } : {}),
  });
}

export function fallbackAttendeeFileName(eventId: string, filters: OrgAttendeeFilters): string {
  return `nguoi-tham-du-${eventId}-${filters.sessionId}.csv`;
}
