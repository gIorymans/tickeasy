import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import type { OrgEventDto, OrgMembershipDto, OrgRoleCode } from "@/types/organization";
import { CITIES } from "./catalog.mock";
import { readMockSessionCookie } from "./mock-utils";
import { readReviewRecords, writeReviewRecord } from "./org-event-review.mock";
import { readProfileState } from "./org-profile-store";
import { mockGetCurrentAccount } from "./session.mock";

/**
 * Organization workspace mocks. Switch the role or organization state on the dev page `/dev/mock`,
 * or from the browser console and then reload (or, to try a role change during the session, run
 * any action without reloading):
 *
 *   document.cookie = "tickeasy_mock_org_role=manager; path=/"
 *   document.cookie = "tickeasy_mock_org_status=suspended; path=/"
 *
 * Roles: `representative` (default, org manager who is the legal representative), `manager`
 * (org manager), `event-manager` (sees assigned events only), `event-manager-unassigned`
 * (no assigned event), `checkin-staff` and `none` (not a member: sent back to the buyer space).
 * Status: `active` (default) or `suspended`.
 */
export const MOCK_ORG_ROLE_COOKIE = "tickeasy_mock_org_role";
export const MOCK_ORG_STATUS_COOKIE = "tickeasy_mock_org_status";

export type MockOrgRole =
  | "representative"
  | "manager"
  | "event-manager"
  | "event-manager-unassigned"
  | "checkin-staff"
  | "none";

export const MOCK_ORG_ROLES: readonly MockOrgRole[] = [
  "representative",
  "manager",
  "event-manager",
  "event-manager-unassigned",
  "checkin-staff",
  "none",
];

const ROLE_CODE: Record<Exclude<MockOrgRole, "none">, OrgRoleCode> = {
  representative: "ORG_MANAGER",
  manager: "ORG_MANAGER",
  "event-manager": "EVENT_MANAGER",
  "event-manager-unassigned": "EVENT_MANAGER",
  "checkin-staff": "CHECKIN_STAFF",
};

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const entry = document.cookie.split("; ").find((item) => item.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.split("=")[1] ?? "") : null;
}

function readMockOrgRole(): MockOrgRole {
  const value = readCookie(MOCK_ORG_ROLE_COOKIE);
  return MOCK_ORG_ROLES.find((role) => role === value) ?? "representative";
}

function readMockSuspended(): boolean {
  return readCookie(MOCK_ORG_STATUS_COOKIE) === "suspended";
}

const ORGANIZATION_ID = "0f3c9a52-6d1e-4b7a-9c2f-5e8d1a4b7c30";
const SUSPENDED_AT = "2026-10-16T08:00:00Z";

/** What each mock event lets you review, listed on the dev page `/dev/mock`. IDs follow catalog ObjectIds. */
export const MOCK_ORG_EVENT_SCENARIOS: readonly { id: string; scenario: string }[] = [
  { id: "6711b2e0d3c2b4e5f6070101", scenario: "Đang bán, 3 suất, thay đổi giá đang chờ duyệt" },
  { id: "6711b2e0d3c2b4e5f6070102", scenario: "Đang tạm dừng bán (bởi Nguyễn An)" },
  { id: "6711b2e0d3c2b4e5f6070103", scenario: "Nháp, chưa từng gửi duyệt" },
  { id: "6711b2e0d3c2b4e5f6070104", scenario: "Bị từ chối lần duyệt đầu, có ghi chú admin" },
  { id: "6711b2e0d3c2b4e5f6070105", scenario: "Chờ duyệt lần đầu" },
  { id: "6711b2e0d3c2b4e5f6070106", scenario: "Đã kết thúc, tên 120 ký tự, đã có quyết toán" },
  { id: "6711b2e0d3c2b4e5f6070107", scenario: "Đã hủy" },
  { id: "6711b2e0d3c2b4e5f6070108", scenario: "Đang bán, 12 suất, thay đổi bị admin từ chối" },
];

const EVENTS: OrgEventDto[] = [
  {
    id: "6711b2e0d3c2b4e5f6070101",
    slug: "dem-nhac-trinh-cong-son-2026",
    name: {
      vi: "Đêm nhạc Trịnh Công Sơn - Hát cho quê hương Việt Nam",
      en: "Trinh Cong Son night - Songs for Vietnam",
    },
    venue: { name: { vi: "Nhà hát Thành phố", en: "Saigon Opera House" }, city: CITIES.HCM },
    status: "PUBLISHED",
    is_sale_paused: false,
    paused_by_name: null,
    paused_at: null,
    sessions: [
      { id: "s-0101-1", starts_at: "2026-10-25T12:30:00Z", status: "SCHEDULED" },
      { id: "s-0101-2", starts_at: "2026-10-26T12:30:00Z", status: "SCHEDULED" },
      { id: "s-0101-3", starts_at: "2026-11-01T12:30:00Z", status: "SCHEDULED" },
    ],
    fee_rate_bp: 500,
    fee_locked_at: "2026-09-02T03:00:00Z",
    rejection_note: null,
    change_request: {
      status: "PENDING",
      submitted_at: "2026-10-17T02:40:00Z",
      reason: "Tăng giá hạng VIP từ 1.500.000 ₫ lên 1.800.000 ₫ theo chi phí dàn dựng mới.",
      review_note: null,
    },
    has_settlement: false,
  },
  {
    id: "6711b2e0d3c2b4e5f6070102",
    slug: "hoi-thao-chuyen-doi-so-mien-trung",
    name: {
      vi: "Hội thảo chuyển đổi số miền Trung",
      en: "Central Vietnam digital transformation forum",
    },
    venue: { name: { vi: "Cung Hội nghị Quốc tế Ariyana", en: "Ariyana Convention Centre" }, city: CITIES.DN },
    status: "PUBLISHED",
    is_sale_paused: true,
    paused_by_name: "Nguyễn An",
    paused_at: "2026-10-18T03:15:00Z",
    sessions: [{ id: "s-0102-1", starts_at: "2026-10-21T01:30:00Z", status: "SCHEDULED" }],
    fee_rate_bp: 450,
    fee_locked_at: "2026-08-20T09:00:00Z",
    rejection_note: null,
    change_request: null,
    has_settlement: false,
  },
  {
    id: "6711b2e0d3c2b4e5f6070103",
    slug: "dem-nhac-acoustic-mua-dong",
    name: { vi: "Đêm nhạc acoustic mùa đông", en: "Winter acoustic night" },
    venue: { name: { vi: "Nhà văn hóa Thanh niên", en: "Youth Cultural House" }, city: CITIES.HCM },
    status: "DRAFT",
    is_sale_paused: false,
    paused_by_name: null,
    paused_at: null,
    sessions: [{ id: "s-0103-1", starts_at: "2026-12-20T12:00:00Z", status: "SCHEDULED" }],
    fee_rate_bp: null,
    fee_locked_at: null,
    rejection_note: null,
    change_request: null,
    has_settlement: false,
  },
  {
    id: "6711b2e0d3c2b4e5f6070104",
    slug: "giai-chay-ven-song-han",
    name: { vi: "Giải chạy ven sông Hàn", en: "Han River run" },
    venue: { name: { vi: "Công viên Biển Đông", en: "East Sea Park" }, city: CITIES.DN },
    status: "REJECTED",
    is_sale_paused: false,
    paused_by_name: null,
    paused_at: null,
    sessions: [
      { id: "s-0104-1", starts_at: "2026-11-15T22:30:00Z", status: "SCHEDULED" },
      { id: "s-0104-2", starts_at: "2026-11-16T22:30:00Z", status: "SCHEDULED" },
    ],
    fee_rate_bp: null,
    fee_locked_at: null,
    rejection_note:
      "Chính sách hoàn vé chưa ghi rõ mốc thời gian. Banner dùng logo nhà tài trợ chưa có văn bản đồng ý, vui lòng bổ sung hoặc thay banner.",
    change_request: null,
    has_settlement: false,
  },
  {
    id: "6711b2e0d3c2b4e5f6070105",
    slug: "trien-lam-gom-bat-trang",
    name: { vi: "Triển lãm gốm Bát Tràng", en: "Bat Trang ceramics exhibition" },
    venue: { name: { vi: "Bảo tàng Mỹ thuật Việt Nam", en: "Vietnam Fine Arts Museum" }, city: CITIES.HN },
    status: "PENDING_APPROVAL",
    is_sale_paused: false,
    paused_by_name: null,
    paused_at: null,
    sessions: [{ id: "s-0105-1", starts_at: "2026-12-05T02:00:00Z", status: "SCHEDULED" }],
    fee_rate_bp: null,
    fee_locked_at: null,
    rejection_note: null,
    change_request: null,
    has_settlement: false,
  },
  {
    id: "6711b2e0d3c2b4e5f6070106",
    slug: "dem-nhac-mua-he-2026",
    name: {
      vi: "Đêm nhạc mùa hè 2026 cùng dàn nhạc giao hưởng trẻ và những giọng ca được yêu thích nhất của các thế hệ khán giả phía Nam",
      en: "Summer night 2026 with the young symphony orchestra and the best-loved voices of several generations of southern audiences",
    },
    venue: {
      name: { vi: "Trung tâm Hội nghị và Triển lãm Sài Gòn Riverside Palace", en: "Saigon Riverside Palace Convention Centre" },
      city: CITIES.HCM,
    },
    status: "COMPLETED",
    is_sale_paused: false,
    paused_by_name: null,
    paused_at: null,
    sessions: [
      { id: "s-0106-1", starts_at: "2026-08-01T12:00:00Z", status: "COMPLETED" },
      { id: "s-0106-2", starts_at: "2026-08-02T12:00:00Z", status: "COMPLETED" },
    ],
    fee_rate_bp: 1000,
    fee_locked_at: "2026-06-10T04:00:00Z",
    rejection_note: null,
    change_request: null,
    has_settlement: true,
  },
  {
    id: "6711b2e0d3c2b4e5f6070107",
    slug: "le-hoi-am-thuc-pho-co",
    name: { vi: "Lễ hội ẩm thực phố cổ", en: "Old Quarter food festival" },
    venue: { name: { vi: "Phố đi bộ Hồ Gươm", en: "Hoan Kiem walking street" }, city: CITIES.HN },
    status: "CANCELLED",
    is_sale_paused: false,
    paused_by_name: null,
    paused_at: null,
    sessions: [
      { id: "s-0107-1", starts_at: "2026-10-21T10:00:00Z", status: "CANCELLED" },
      { id: "s-0107-2", starts_at: "2026-10-22T10:00:00Z", status: "CANCELLED" },
    ],
    fee_rate_bp: 500,
    fee_locked_at: "2026-09-01T02:00:00Z",
    rejection_note: null,
    change_request: null,
    has_settlement: true,
  },
  {
    id: "6711b2e0d3c2b4e5f6070108",
    slug: "kich-noi-tieng-chuong-chieu",
    name: { vi: "Kịch nói: Tiếng chuông chiều", en: "Play: The evening bell" },
    venue: { name: { vi: "Nhà hát Kịch Hà Nội", en: "Hanoi Drama Theatre" }, city: CITIES.HN },
    status: "PUBLISHED",
    is_sale_paused: false,
    paused_by_name: null,
    paused_at: null,
    sessions: Array.from({ length: 12 }, (_, index) => ({
      id: `s-0108-${index + 1}`,
      starts_at: new Date(Date.UTC(2026, 9, 20 + index, 12, 30)).toISOString().replace(".000Z", "Z"),
      status: "SCHEDULED" as const,
    })),
    fee_rate_bp: 450,
    fee_locked_at: "2026-09-12T08:00:00Z",
    rejection_note: null,
    change_request: {
      status: "REJECTED",
      submitted_at: "2026-10-15T07:00:00Z",
      reason: "Đổi địa điểm suất 25/10 sang Nhà hát Lớn Hà Nội.",
      review_note: "Chưa có văn bản xác nhận của Nhà hát Lớn Hà Nội cho ngày 25/10. Gửi kèm văn bản rồi gửi lại.",
    },
    has_settlement: false,
  },
];

// A second completed event exercises the collapsed archive while the first needs finance attention.
EVENTS.push({
  ...EVENTS[5],
  id: "6711b2e0d3c2b4e5f6070109",
  slug: "dem-nhac-thang-tam",
  name: { vi: "Đêm nhạc tháng Tám", en: "August music night" },
});

/** Events assigned to the `event-manager` mock (business rule 5.2). */
export const MOCK_ASSIGNED_EVENT_IDS: ReadonlySet<string> = new Set([
  "6711b2e0d3c2b4e5f6070101",
  "6711b2e0d3c2b4e5f6070102",
  "6711b2e0d3c2b4e5f6070104",
  "6711b2e0d3c2b4e5f6070108",
]);

// The real gateway rejects a call made with a stale membership. The mock remembers the role it
// last reported so that switching the cookie mid-session behaves the same way.
let lastReportedRole: MockOrgRole | null = null;

function requireSession(): void {
  if (!readMockSessionCookie()) {
    throw new ApiError(API_ERROR_CODES.unauthenticated, "No session", 401);
  }
}

function failIfMembershipChanged(role: MockOrgRole): void {
  if (lastReportedRole === null || lastReportedRole === role) return;
  if (role === "none") {
    throw new ApiError(API_ERROR_CODES.orgMembershipRevoked, "Membership removed", 403);
  }
  throw new ApiError(API_ERROR_CODES.orgRoleChanged, "Membership role changed", 403);
}

/** Mock of `GET /api/v1/memberships/current`; `data` is null for an account without membership. */
export function mockGetCurrentMembership(): ApiResponse<OrgMembershipDto | null> {
  requireSession();
  const role = readMockOrgRole();
  lastReportedRole = role;
  if (role === "none") return { data: null, meta: {} };

  const suspended = readMockSuspended();
  const profile = readProfileState();
  const accountId = mockGetCurrentAccount().data.id;
  const profileMember = profile?.data.managers.find((member) => member.account_id === accountId);
  const membershipId = profileMember?.id ?? "4d2b7e10-8c3a-4f5e-9b1d-6a0c2e4f8b21";
  const transferred = profile?.data.transfer?.status === "COMPLETED";
  return {
    data: {
      membership_id: membershipId,
      role_code: ROLE_CODE[role],
      is_representative: ROLE_CODE[role] === "ORG_MANAGER" && (transferred ? membershipId === profile.data.representative_membership_id : profileMember && accountId !== profile?.initial_account_id ? profileMember.is_representative : role === "representative"),
      organization: {
        id: ORGANIZATION_ID,
        display_name: profile?.data.display.display_name ?? "Công ty TNHH Sự kiện Ánh Dương",
        logo_url: profile?.data.display.logo_url ?? null,
        status: suspended ? "SUSPENDED" : "ACTIVE",
        suspension_reason: suspended
          ? "Công nợ phí cổng thanh toán của sự kiện Lễ hội ẩm thực phố cổ quá hạn 30 ngày."
          : null,
      },
    },
    meta: {},
  };
}

/**
 * Mock of `GET /api/v1/organizations/current/events/{eventId}`.
 * @throws ApiError `ORG_ROLE_CHANGED` / `ORG_MEMBERSHIP_REVOKED` (403) after a membership change,
 *   `ORG_EVENT_FORBIDDEN` (403) for an unassigned event, `CATALOG_EVENT_NOT_FOUND` (404)
 */
export function mockGetOrgEvent(eventId: string): ApiResponse<OrgEventDto> {
  requireSession();
  const role = readMockOrgRole();
  failIfMembershipChanged(role);
  if (role === "none" || role === "checkin-staff") {
    throw new ApiError(API_ERROR_CODES.orgEventForbidden, "Not a workspace member", 403);
  }

  const record = readReviewRecords()[eventId];
  const event = record?.deleted ? undefined : record?.event ?? EVENTS.find((item) => item.id === eventId);
  if (!event) {
    throw new ApiError(API_ERROR_CODES.eventNotFound, `Event ${eventId} not found`, 404);
  }

  const isEventManager = ROLE_CODE[role] === "EVENT_MANAGER";
  const assigned = record?.assigned === true || (role === "event-manager" && MOCK_ASSIGNED_EVENT_IDS.has(eventId));
  if (isEventManager && !assigned) {
    throw new ApiError(API_ERROR_CODES.orgEventForbidden, "Event not assigned", 403);
  }

  let data: OrgEventDto = event;
  // Suspending the organization pauses every event on sale (business rule 3.6).
  if (readMockSuspended() && event.status === "PUBLISHED" && !event.is_sale_paused) {
    data = { ...data, is_sale_paused: true, paused_by_name: null, paused_at: SUSPENDED_AT };
  }
  // Fees and settlements are never sent to event managers (permission matrix 6.2).
  if (isEventManager) {
    data = { ...data, fee_rate_bp: null, fee_locked_at: null, has_settlement: false };
  }
  return { data, meta: {} };
}

/** Persist an authorized lifecycle change without overwriting fields hidden from the current role. */
export function mockMutateOrgEvent(eventId: string, update: (event: OrgEventDto) => void): void {
  mockGetOrgEvent(eventId);
  const record = readReviewRecords()[eventId];
  const source = record?.event ?? EVENTS.find((event) => event.id === eventId);
  if (!source) throw new ApiError(API_ERROR_CODES.eventNotFound, "Event not found", 404);
  const event = structuredClone(source);
  update(event);
  writeReviewRecord(event, record?.values ?? null);
}

/** Authorized event list; shares the same role checks and scoped detail projection. */
export function mockGetOrgEvents(): ApiResponse<OrgEventDto[]> {
  requireSession();
  const role = readMockOrgRole();
  failIfMembershipChanged(role);
  if (role === "none" || role === "checkin-staff") {
    throw new ApiError(API_ERROR_CODES.orgEventForbidden, "Not a workspace member", 403);
  }
  const records = readReviewRecords();
  const all = [...EVENTS.filter((event) => !records[event.id]?.deleted), ...Object.values(records).filter((record) => !record.deleted && !EVENTS.some((event) => event.id === record.event.id)).map((record) => record.event)];
  const events = all.filter(
    (event) => ROLE_CODE[role] !== "EVENT_MANAGER" || records[event.id]?.assigned || (role === "event-manager" && MOCK_ASSIGNED_EVENT_IDS.has(event.id)),
  );
  return { data: events.map((event) => mockGetOrgEvent(event.id).data), meta: {} };
}
