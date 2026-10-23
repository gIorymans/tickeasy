import { ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import type { OrgEventListItemDto, OrgEventNextAction } from "@/types/organization";
import { readMockCookie } from "./mock-utils";
import { mockGetOrgEvents } from "./org-workspace.mock";
import { readReviewRecords } from "./org-event-review.mock";
import { mockGetCategories } from "./catalog.mock";

/** `empty`, `error`, or `many` exercise the list without adding controls to the product UI. */
export const MOCK_ORG_EVENT_LIST_COOKIE = "tickeasy_mock_org_event_list";

interface ListFixture {
  banner: string | null;
  category: { vi: string; en: string };
  sold: number;
  issued: number;
  gross: number;
  action: OrgEventNextAction | null;
}

const MUSIC = { vi: "Âm nhạc", en: "Music" };
const FIXTURES: Record<string, ListFixture> = {
  "6711b2e0d3c2b4e5f6070101": { banner: "/mocks/events/dem-nhac-trinh-cong-son-2026.jpg", category: MUSIC, sold: 8412, issued: 12000, gross: 12618000000, action: null },
  "6711b2e0d3c2b4e5f6070102": { banner: "/mocks/events/hoi-thao-chuyen-doi-so-mien-trung.jpg", category: { vi: "Hội thảo", en: "Conference" }, sold: 812, issued: 1000, gross: 406000000, action: null },
  "6711b2e0d3c2b4e5f6070103": { banner: null, category: MUSIC, sold: 0, issued: 0, gross: 0, action: "REFUND_POLICY_MISSING" },
  "6711b2e0d3c2b4e5f6070104": { banner: null, category: { vi: "Thể thao", en: "Sports" }, sold: 0, issued: 5000, gross: 0, action: "REVIEW_REQUIRED" },
  "6711b2e0d3c2b4e5f6070105": { banner: null, category: { vi: "Triển lãm", en: "Exhibition" }, sold: 0, issued: 2000, gross: 0, action: null },
  "6711b2e0d3c2b4e5f6070106": { banner: null, category: MUSIC, sold: 50000, issued: 50000, gross: 25000000000, action: "SETTLEMENT_HELD" },
  "6711b2e0d3c2b4e5f6070107": { banner: null, category: { vi: "Lễ hội", en: "Festival" }, sold: 645, issued: 1000, gross: 129000000, action: null },
  "6711b2e0d3c2b4e5f6070108": { banner: "/mocks/events/kich-noi-tieng-chuong-chieu.jpg", category: { vi: "Sân khấu", en: "Theatre" }, sold: 1240, issued: 2400, gross: 1860000000, action: "CHANGE_REJECTED" },
  "6711b2e0d3c2b4e5f6070109": { banner: null, category: MUSIC, sold: 1240, issued: 1500, gross: 620000000, action: "SETTLEMENT_READY" },
};

/** Mock of the organization event ledger, with finance fields removed at the gateway boundary. */
export function mockGetOrgEventList(): ApiResponse<OrgEventListItemDto[]> {
  const authorized = mockGetOrgEvents();
  const scenario = readMockCookie(MOCK_ORG_EVENT_LIST_COOKIE);
  if (scenario === "error") throw new ApiError("CATALOG_EVENT_LIST_UNAVAILABLE", "Event list unavailable", 503);
  if (scenario === "empty") return { data: [], meta: {} };
  const isManager = readMockCookie("tickeasy_mock_org_role")?.startsWith("event-manager") !== true;
  const records = readReviewRecords();
  const data = authorized.data.map((event): OrgEventListItemDto => {
    const values = records[event.id]?.values;
    const fixture = FIXTURES[event.id] ?? { banner: null, category: MUSIC, sold: 0, issued: 0, gross: 0, action: null };
    const action = !isManager && fixture.action?.startsWith("SETTLEMENT") ? null : fixture.action;
    return {
      ...event,
      banner_url: values?.bannerUrl ?? fixture.banner,
      category_name: values ? mockGetCategories().data.find((category) => category.id === values.categoryId)?.name ?? fixture.category : fixture.category,
      tickets_sold: fixture.sold,
      tickets_issued: values?.ticketing.ticketClasses.reduce((sum, item) => sum + (item.totalQuantity ?? 0), 0) ?? fixture.issued,
      gross_amount: fixture.gross,
      currency: "VND",
      settlement_status: isManager && event.has_settlement ? (event.id.endsWith("0106") ? "ON_HOLD" : "CALCULATED") : null,
      next_action: event.status === "PENDING_APPROVAL" ? null : action ? { code: action, count: action === "REVIEW_REQUIRED" ? 2 : null } : null,
    };
  });
  // Copies deliberately keep the same valid detail target; only the list render key varies.
  const result = scenario === "many" ? Array.from({ length: 40 }, (_, index) => data[index % data.length]).filter(Boolean) : data;
  return { data: result, meta: {} };
}
