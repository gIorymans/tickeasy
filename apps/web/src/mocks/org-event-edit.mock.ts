import { emptyEventDraft } from "@/lib/organization/event-draft";
import type { OrgEventEditData } from "@/types/org-event-edit";
import { mockGetOrgEventOverview } from "./org-event-overview.mock";
import { mockGetOrgEvent } from "./org-workspace.mock";
import { readReviewRecords } from "./org-event-review.mock";

/** Full approved fixture joined to the same inventory used by the overview screen. */
export function mockGetEventEdit(eventId: string): OrgEventEditData {
  const event = mockGetOrgEvent(eventId).data;
  const overview = mockGetOrgEventOverview(eventId).data;
  const values = emptyEventDraft();
  values.name = structuredClone(event.name);
  values.venue = { name: structuredClone(event.venue.name), address: event.venue.city.code === "HN" ? { vi: "42 Tràng Tiền, Hà Nội", en: "42 Trang Tien, Hanoi" } : event.venue.city.code === "DN" ? { vi: "107 Võ Nguyên Giáp, Đà Nẵng", en: "107 Vo Nguyen Giap, Da Nang" } : { vi: "7 Công trường Lam Sơn, Thành phố Hồ Chí Minh", en: "7 Lam Son Square, Ho Chi Minh City" }, cityCode: event.venue.city.code, cityName: event.venue.city.name, latitude: 10.776, longitude: 106.703, maxCapacity: 1500 };
  values.description = { vi: "<p>Thông tin chương trình, nghệ sĩ và hướng dẫn tham dự đã được ban tổ chức công bố.</p>", en: "<p>Program details, artists and attendance instructions published by the organizer.</p>" };
  values.categoryId = "music";
  values.saleStartAt = overview.sales_open_at;
  values.saleEndAt = event.sessions.at(-1)?.starts_at ?? null;
  values.sessions = event.sessions.filter((session) => session.status !== "CANCELLED").map((session) => ({ id: session.id, startsAt: session.starts_at, endsAt: new Date(Date.parse(session.starts_at) + 2 * 3600_000).toISOString(), checkinOpensAt: new Date(Date.parse(session.starts_at) - 2 * 3600_000).toISOString(), checkinClosesAt: new Date(Date.parse(session.starts_at) + 3600_000).toISOString() }));
  values.ticketing = {
    templateId: "approved-template",
    zones: [{ id: "approved-seated", name: "Khán phòng", type: "SEATED", color: "#7A3FC4", capacity: null, seatCount: 1000 }, { id: "approved-ga", name: "Không đánh số", type: "GA", color: "#1F7A8C", capacity: 500, seatCount: 0 }],
    ticketClasses: overview.ticket_classes.map((ticket) => ({ id: ticket.id, name: ticket.name, seatType: ticket.id === "class-standing" ? "GA" : "NUMBERED", zones: [ticket.id === "class-standing" ? "approved-ga" : "approved-seated"], price: ticket.price, currency: "VND", totalQuantity: overview.inventory.find((row) => row.ticket_class_id === ticket.id)?.total_quantity ?? 0, maxPerOrder: 4, saleStartAt: values.saleStartAt, saleEndAt: values.saleEndAt, offers: [] })),
  };
  const firstClass = values.ticketing.ticketClasses[0];
  if (firstClass) firstClass.offers = [{ id: "approved-early-quantity", type: "QUANTITY", price: Math.floor((firstClass.price ?? 0) * 9 / 10), quantity: 20, startsAt: null, endsAt: null }];
  const approvedValues = structuredClone(readReviewRecords()[eventId]?.values ?? values);
  approvedValues.sessions = approvedValues.sessions.filter((session) => event.sessions.some((item) => item.id === session.id && item.status !== "CANCELLED"));
  return { values: approvedValues, inventory: overview.inventory.filter((row) => event.sessions.some((session) => session.id === row.session_id && session.status !== "CANCELLED")).map((row) => ({ sessionId: row.session_id, ticketClassId: row.ticket_class_id, sold: row.tickets_sold })), seatMapLocked: event.status === "PUBLISHED", maxRefundRateBp: 8000 };
}
