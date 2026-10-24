/**
 * Static mock data for the "Việc cần xử lý" inbox screen (TASK 03).
 * Used while the backend APIs for this screen are not yet available.
 * Replace with real API calls once the relevant endpoints are ready.
 */

import { addWorkingDays } from "@/lib/admin/sla";
import type { OrganizerApplicationStatus, OrganizationType, SettlementStatus } from "@/types/admin";

// ---------------------------------------------------------------------------
// Reference point: "now" for mock SLA calculation
// ---------------------------------------------------------------------------
const NOW_MS = Date.now();

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

// ---------------------------------------------------------------------------
// Table 1 – Hồ sơ ban tổ chức & thay đổi pháp lý chờ duyệt
// ---------------------------------------------------------------------------

export type OrgApplicationType = "NEW_APPLICATION" | "LEGAL_CHANGE" | "BANK_CHANGE";

export interface InboxOrganizerRow {
  id: string;
  /** Tên pháp lý của tổ chức */
  legalName: string;
  orgType: OrganizationType;
  taxCode: string | null;
  submittedAt: string;
  slaDueAt: string;
  status: OrganizerApplicationStatus;
  requestType: OrgApplicationType;
  /** admin đang xử lý */
  assignee: { accountId: string; name: string } | null;
}

export const MOCK_INBOX_ORGANIZER_ROWS: InboxOrganizerRow[] = [
  // Quá hạn - lên đầu
  {
    id: "org-001",
    legalName: "Công ty TNHH Âm Nhạc Việt",
    orgType: "BUSINESS",
    taxCode: "0123456789",
    submittedAt: iso(NOW_MS - 5 * 24 * 3_600_000),
    slaDueAt: iso(addWorkingDays(NOW_MS, -1)), // quá hạn 1 ngày
    status: "SUBMITTED",
    requestType: "NEW_APPLICATION",
    assignee: null,
  },
  {
    id: "org-002",
    legalName: "Nguyễn Thị Hoa",
    orgType: "INDIVIDUAL",
    taxCode: null,
    submittedAt: iso(NOW_MS - 4 * 24 * 3_600_000),
    slaDueAt: iso(addWorkingDays(NOW_MS, -0.5)), // quá hạn nửa ngày
    status: "REVIEWING",
    requestType: "NEW_APPLICATION",
    assignee: { accountId: "admin-01", name: "Trần Minh Tuấn" },
  },
  // Sắp hết hạn (< 8h)
  {
    id: "org-003",
    legalName: "Sân Khấu Kịch Bình Minh",
    orgType: "BUSINESS",
    taxCode: "0312345678",
    submittedAt: iso(NOW_MS - 2 * 24 * 3_600_000),
    slaDueAt: iso(addWorkingDays(NOW_MS, 0.3)), // ~7 giờ
    status: "SUBMITTED",
    requestType: "LEGAL_CHANGE",
    assignee: null,
  },
  // Còn hạn bình thường
  {
    id: "org-004",
    legalName: "Công ty CP Giải Trí Hà Nội",
    orgType: "BUSINESS",
    taxCode: "0105432198",
    submittedAt: iso(NOW_MS - 1 * 24 * 3_600_000),
    slaDueAt: iso(addWorkingDays(NOW_MS, 1)),
    status: "SUBMITTED",
    requestType: "NEW_APPLICATION",
    assignee: null,
  },
  {
    id: "org-005",
    legalName: "Lê Văn Tùng",
    orgType: "INDIVIDUAL",
    taxCode: null,
    submittedAt: iso(NOW_MS - 18 * 3_600_000),
    slaDueAt: iso(addWorkingDays(NOW_MS, 2)),
    status: "NEEDS_INFO",
    requestType: "NEW_APPLICATION",
    assignee: { accountId: "admin-02", name: "Phạm Hà Linh" },
  },
  {
    id: "org-006",
    legalName: "Ticketbox Media JSC",
    orgType: "BUSINESS",
    taxCode: "0200123456",
    submittedAt: iso(NOW_MS - 12 * 3_600_000),
    slaDueAt: iso(addWorkingDays(NOW_MS, 2)),
    status: "SUBMITTED",
    requestType: "BANK_CHANGE",
    assignee: null,
  },
  {
    id: "org-007",
    legalName: "Công ty TNHH Sự Kiện Phương Nam",
    orgType: "BUSINESS",
    taxCode: "0302987654",
    submittedAt: iso(NOW_MS - 6 * 3_600_000),
    slaDueAt: iso(addWorkingDays(NOW_MS, 2)),
    status: "REVIEWING",
    requestType: "NEW_APPLICATION",
    assignee: null,
  },
];

/** Tổng số hồ sơ trong hàng đợi (dùng cho liên kết "Xem tất cả N"). */
export const MOCK_INBOX_ORGANIZER_TOTAL = 27;

// ---------------------------------------------------------------------------
// Table 2 – Sự kiện mới & thay đổi quan trọng chờ duyệt
// ---------------------------------------------------------------------------

export type EventReviewType = "NEW_EVENT" | "IMPORTANT_CHANGE";
export type EventReviewStatus = "SUBMITTED" | "REVIEWING";

export interface InboxEventRow {
  id: string;
  eventName: string;
  organizerName: string;
  reviewType: EventReviewType;
  submittedAt: string;
  /** Suất diễn gần nhất */
  nearestPerformanceAt: string | null;
  status: EventReviewStatus;
  assignee: { accountId: string; name: string } | null;
  /** Sự kiện sắp mở bán nên ưu tiên - tính theo ngày */
  saleStartAt: string | null;
}

export const MOCK_INBOX_EVENT_ROWS: InboxEventRow[] = [
  // Sắp diễn + đang xem xét
  {
    id: "evt-001",
    eventName: "Vietnam Music Festival 2026",
    organizerName: "Công ty TNHH Âm Nhạc Việt",
    reviewType: "NEW_EVENT",
    submittedAt: iso(NOW_MS - 3 * 24 * 3_600_000),
    nearestPerformanceAt: iso(NOW_MS + 5 * 24 * 3_600_000), // 5 ngày nữa
    saleStartAt: iso(NOW_MS + 1 * 24 * 3_600_000), // mở bán ngày mai
    status: "REVIEWING",
    assignee: { accountId: "admin-01", name: "Trần Minh Tuấn" },
  },
  {
    id: "evt-002",
    eventName: "Đêm Nhạc Trịnh Công Sơn",
    organizerName: "Sân Khấu Kịch Bình Minh",
    reviewType: "NEW_EVENT",
    submittedAt: iso(NOW_MS - 2 * 24 * 3_600_000),
    nearestPerformanceAt: iso(NOW_MS + 7 * 24 * 3_600_000),
    saleStartAt: iso(NOW_MS + 2 * 24 * 3_600_000),
    status: "SUBMITTED",
    assignee: null,
  },
  {
    id: "evt-003",
    eventName: "Ha Noi Rock City Vol.12",
    organizerName: "Công ty CP Giải Trí Hà Nội",
    reviewType: "IMPORTANT_CHANGE",
    submittedAt: iso(NOW_MS - 1 * 24 * 3_600_000),
    nearestPerformanceAt: iso(NOW_MS + 10 * 24 * 3_600_000),
    saleStartAt: null,
    status: "SUBMITTED",
    assignee: null,
  },
  {
    id: "evt-004",
    eventName: "Comedy Night với Hoàng Thùy Linh",
    organizerName: "Ticketbox Media JSC",
    reviewType: "NEW_EVENT",
    submittedAt: iso(NOW_MS - 18 * 3_600_000),
    nearestPerformanceAt: iso(NOW_MS + 14 * 24 * 3_600_000),
    saleStartAt: null,
    status: "SUBMITTED",
    assignee: null,
  },
  {
    id: "evt-005",
    eventName: "Hội Thảo Khởi Nghiệp 2026",
    organizerName: "Công ty TNHH Sự Kiện Phương Nam",
    reviewType: "NEW_EVENT",
    submittedAt: iso(NOW_MS - 10 * 3_600_000),
    nearestPerformanceAt: iso(NOW_MS + 21 * 24 * 3_600_000),
    saleStartAt: null,
    status: "SUBMITTED",
    assignee: null,
  },
];

/** Tổng số sự kiện trong hàng đợi duyệt. */
export const MOCK_INBOX_EVENT_TOTAL = 14;

// ---------------------------------------------------------------------------
// Table 3 – Quyết toán cần xử lý (đã tính chưa duyệt chốt, gần hạn D+15)
// ---------------------------------------------------------------------------

export interface InboxSettlementRow {
  id: string;
  eventName: string;
  organizerName: string;
  /** Mốc D = ngày kết thúc sự kiện */
  settlementDateD: string;
  /** Hạn giải ngân D+15 - hiển thị như SLA */
  payoutDueAt: string;
  netRevenue: number;
  status: SettlementStatus;
}

export const MOCK_INBOX_SETTLEMENT_ROWS: InboxSettlementRow[] = [
  // Quá hạn giải ngân - lên đầu
  {
    id: "stl-001",
    eventName: "Spring Concert 2026",
    organizerName: "Công ty TNHH Âm Nhạc Việt",
    settlementDateD: iso(NOW_MS - 20 * 24 * 3_600_000),
    payoutDueAt: iso(NOW_MS - 5 * 24 * 3_600_000), // quá hạn 5 ngày
    netRevenue: 145_000_000,
    status: "CALCULATED",
  },
  // Sắp đến hạn (< 2 ngày)
  {
    id: "stl-002",
    eventName: "Kịch Tết Bính Ngọ",
    organizerName: "Sân Khấu Kịch Bình Minh",
    settlementDateD: iso(NOW_MS - 15 * 24 * 3_600_000),
    payoutDueAt: iso(NOW_MS + 1 * 24 * 3_600_000), // còn 1 ngày
    netRevenue: 78_500_000,
    status: "APPROVED",
  },
  {
    id: "stl-003",
    eventName: "Fashion Night Out",
    organizerName: "Ticketbox Media JSC",
    settlementDateD: iso(NOW_MS - 14 * 24 * 3_600_000),
    payoutDueAt: iso(NOW_MS + 1.5 * 24 * 3_600_000), // còn ~1.5 ngày
    netRevenue: 210_000_000,
    status: "CALCULATED",
  },
  // Còn hạn bình thường
  {
    id: "stl-004",
    eventName: "Ha Noi Rock City Vol.11",
    organizerName: "Công ty CP Giải Trí Hà Nội",
    settlementDateD: iso(NOW_MS - 10 * 24 * 3_600_000),
    payoutDueAt: iso(NOW_MS + 5 * 24 * 3_600_000),
    netRevenue: 95_200_000,
    status: "ON_HOLD",
  },
  {
    id: "stl-005",
    eventName: "Tech Summit Saigon",
    organizerName: "Công ty TNHH Sự Kiện Phương Nam",
    settlementDateD: iso(NOW_MS - 8 * 24 * 3_600_000),
    payoutDueAt: iso(NOW_MS + 7 * 24 * 3_600_000),
    netRevenue: 320_000_000,
    status: "CALCULATED",
  },
];

/** Tổng số quyết toán cần xử lý. */
export const MOCK_INBOX_SETTLEMENT_TOTAL = 12;

/** "Bây giờ" khi module được nạp, để các bảng tính SLA nhất quán. */
export const MOCK_NOW_MS = NOW_MS;
