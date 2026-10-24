import { ApiError } from "@/lib/api/api-error";
import type { ApiResponse, PaginationMeta } from "@/lib/api/types";
import type {
    OrgAttendeeDto,
    OrgAttendeeFilters,
    OrgAttendeesData,
} from "@/types/org-attendees";
import { mockGetOrgEventOverview } from "./org-event-overview.mock";
import { mockGetOrgEvent } from "./org-workspace.mock";
import { readMockCookie } from "./mock-utils";

/** Scenarios: empty, loading, error, export-error, large (50,000 tickets in one session). */
export const MOCK_ATTENDEES_COOKIE = "tickeasy_mock_attendees";
const CUSTOMER_NAMES = [
    "Nguyễn Minh Anh",
    "Trần Hoàng Nam",
    "Lê Thảo Nguyên",
    "Phạm Ngọc Hà",
    "Võ Tuấn Kiệt",
    "Đặng Phương Linh",
    "Nguyễn Thị Hoàng Yến Nhi",
    "Bùi Gia Hân",
];

function filteredTickets(eventId: string, filters: OrgAttendeeFilters) {
    const event = mockGetOrgEvent(eventId).data;
    const scenario = readMockCookie(MOCK_ATTENDEES_COOKIE);
    if (scenario === "error")
        throw new ApiError(
            "TICKETING_ATTENDEES_UNAVAILABLE",
            "Attendees unavailable",
            503,
        );
    const session = event.sessions.find(
        (item) => item.id === filters.sessionId,
    );
    if (!session)
        throw new ApiError(
            "TICKETING_SESSION_NOT_FOUND",
            "Session not in this event",
            404,
        );
    const overview = mockGetOrgEventOverview(eventId).data;
    const ticketClasses = overview.ticket_classes.map(({ id, name }) => ({
        id,
        name,
    }));
    const inventory = overview.inventory.filter(
        (item) => item.session_id === session.id,
    );
    const isEmpty =
        scenario === "empty" ||
        ["DRAFT", "REJECTED", "PENDING_APPROVAL", "APPROVED"].includes(
            event.status,
        );
    let offset = 0;
    const tickets = ticketClasses
        .flatMap((ticketClass, classIndex) => {
            const quantity = isEmpty
                ? 0
                : scenario === "large"
                  ? 10_000
                  : (inventory.find(
                        (item) => item.ticket_class_id === ticketClass.id,
                    )?.tickets_sold ?? 0);
            const start = offset;
            offset += quantity;
            return Array.from(
                { length: quantity },
                (_, index): OrgAttendeeDto => {
                    const serial = start + index;
                    const canCheckIn =
                        Date.parse(session.starts_at) - 2 * 3_600_000 <=
                        Date.now();
                    const status =
                        event.status === "CANCELLED" ||
                        session.status === "CANCELLED" ||
                        serial % 29 === 0
                            ? "VOIDED"
                            : canCheckIn && serial % 3 !== 0
                              ? "CHECKED_IN"
                              : serial % 37 === 0
                                ? "CANCELLATION_PENDING"
                                : "VALID";
                    const unnumbered = ticketClass.id === "class-standing";
                    // Fixtures contain masked contacts only; no unmasked source or QR secret is shipped.
                    return {
                        id: `VE-${session.id.slice(2)}-${String(serial + 1).padStart(5, "0")}`,
                        order_id: `DH-${session.id.slice(2)}-${String(Math.floor(serial / 2) + 1).padStart(5, "0")}`,
                        session_id: session.id,
                        customer_name:
                            serial % 43 === 0
                                ? null
                                : CUSTOMER_NAMES[
                                      serial % CUSTOMER_NAMES.length
                                  ],
                        customer_phone_masked: `090****${String(serial % 1000).padStart(3, "0")}`,
                        customer_email_masked:
                            serial % 17 === 0
                                ? null
                                : `n***${serial % 10}@example.com`,
                        ticket_class_id: ticketClass.id,
                        ticket_class_name: ticketClass.name,
                        zone_name: unnumbered
                            ? { vi: "Không đánh số", en: "General admission" }
                            : { vi: "Khán phòng", en: "Auditorium" },
                        seat_label: unnumbered
                            ? null
                            : `${String.fromCharCode(65 + classIndex)}${index + 1}`,
                        status,
                        checked_in_at:
                            status === "CHECKED_IN"
                                ? new Date(
                                      Date.parse(session.starts_at) -
                                          (30 + (serial % 60)) * 60_000,
                                  ).toISOString()
                                : null,
                    };
                },
            );
        })
        .filter(
            (ticket) =>
                (!filters.ticketClassId ||
                    ticket.ticket_class_id === filters.ticketClassId) &&
                (!filters.status || ticket.status === filters.status) &&
                ticket.order_id
                    .toLocaleLowerCase()
                    .includes(filters.orderCode.trim().toLocaleLowerCase()),
        );
    return { tickets, ticket_classes: ticketClasses };
}

/** Authorized, event-scoped projection with standard 50-row pagination. */
export function mockGetOrgAttendees(
    eventId: string,
    filters: OrgAttendeeFilters,
    page: number,
): ApiResponse<OrgAttendeesData, PaginationMeta> {
    const data = filteredTickets(eventId, filters);
    const pageSize = 50;
    return {
        data: {
            ...data,
            tickets: data.tickets.slice((page - 1) * pageSize, page * pageSize),
        },
        meta: {
            total: data.tickets.length,
            page,
            page_size: pageSize,
            has_next: page * pageSize < data.tickets.length,
        },
    };
}

/** Export all matching rows, independently of the currently visible table page. */
export function mockExportOrgAttendees(
    eventId: string,
    filters: OrgAttendeeFilters,
): ApiResponse<OrgAttendeeDto[]> {
    mockGetOrgEvent(eventId);
    if (readMockCookie(MOCK_ATTENDEES_COOKIE) === "export-error")
        throw new ApiError(
            "TICKETING_EXPORT_UNAVAILABLE",
            "Attendee export unavailable",
            503,
        );
    return { data: filteredTickets(eventId, filters).tickets, meta: {} };
}
