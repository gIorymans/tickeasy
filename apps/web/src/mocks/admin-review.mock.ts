import { addWorkingDays } from "@/lib/admin/sla";
import { matchesSearchTerm } from "@/lib/admin/search-match";
import type { ApiResponse } from "@/lib/api/types";
import type {
  AuditEntryDto,
  DocumentPageDto,
  OrganizationType,
  OrganizerApplicationListMeta,
  OrganizerApplicationRowDto,
  OrganizerApplicationStatus,
  SettlementStatus,
  SystemParametersDto,
} from "@/types/admin";
import { assertMockSession } from "./session.mock";

/**
 * Mocks behind the shared admin components (ADMIN_TASKS.md TASK 02), shown on the dev page
 * `/admin/dev-components`. Data is generated once per page load around the current time, so SLA
 * deadlines cover every state (due, due soon, overdue).
 */

/** Account id of the mock platform admin (see `admin.mock.ts`), used for "Bạn đang xử lý". */
export const MOCK_CURRENT_ADMIN = { account_id: "2c8e4b17-9f3a-4d6e-b1c5-7a0d3e9f6b42", name: "Lê Hoàng Phương Thảo" };
const OTHER_ADMIN = { account_id: "a41d7e93-5c2b-4f8a-9e16-3b7c0d5f2a84", name: "Trương Quốc Huy" };

const SYSTEM_PARAMETERS: SystemParametersDto = {
  organizer_application_sla_business_days: 2,
  sla_due_soon_hours: 24,
  supplement_deadline_days: 14,
  supplement_reminder_days: 3,
  invitation_expiry_days: 7,
};

/** Mock of `GET /api/v1/admin/system-parameters`. */
export function mockGetSystemParameters(): ApiResponse<SystemParametersDto> {
  assertMockSession();
  return { data: SYSTEM_PARAMETERS, meta: {} };
}

const LEGAL_NAMES: { name: string; type: OrganizationType }[] = [
  { name: "Công ty TNHH Truyền thông và Giải trí Sân Khấu Việt", type: "BUSINESS" },
  { name: "Công ty Cổ phần Sự kiện Ariyana Đà Nẵng", type: "BUSINESS" },
  { name: "Hộ kinh doanh Phòng trà Bến Thành", type: "INDIVIDUAL" },
  { name: "Trần Minh Nhật", type: "INDIVIDUAL" },
  {
    name: "Công ty Trách nhiệm Hữu hạn Một Thành viên Dịch vụ Tổ chức Biểu diễn Nghệ thuật và Hội nghị Quốc tế Hồ Gươm",
    type: "BUSINESS",
  },
  { name: "Công ty TNHH Âm nhạc Gió Bấc", type: "BUSINESS" },
  { name: "Nguyễn Thị Thu Trang", type: "INDIVIDUAL" },
  { name: "Công ty Cổ phần Thể thao Marathon Cửu Long", type: "BUSINESS" },
  { name: "Hộ kinh doanh Quán Acoustic Lặng", type: "INDIVIDUAL" },
  { name: "Công ty TNHH Kịch nói Tuổi Trẻ Sài Gòn", type: "BUSINESS" },
  { name: "Phan Đức Lâm", type: "INDIVIDUAL" },
  { name: "Công ty Cổ phần Hội chợ Triển lãm Phương Nam", type: "BUSINESS" },
  { name: "Công ty TNHH Sản xuất Chương trình Mùa Hạ Xanh", type: "BUSINESS" },
  { name: "Hộ kinh doanh Nhà hát Múa rối Bàn Tay Vàng", type: "INDIVIDUAL" },
  { name: "Lý Hải Yến", type: "INDIVIDUAL" },
  { name: "Công ty TNHH Workshop Gốm Bát Tràng Mới", type: "BUSINESS" },
];

const STATUS_CYCLE: OrganizerApplicationStatus[] = [
  "SUBMITTED",
  "REVIEWING",
  "SUBMITTED",
  "NEEDS_INFO",
  "REVIEWING",
  "APPROVED",
  "SUBMITTED",
  "REJECTED",
  "REVIEWING",
  "EXPIRED",
  "SUBMITTED",
  "APPROVED",
];

const HOUR_MS = 3_600_000;
const LOAD_TIME = Date.now();

function taxCodeFor(index: number, type: OrganizationType): string | null {
  if (type === "INDIVIDUAL" && index % 3 === 0) return null;
  const base = String(310_000_000_0 + index * 7_919_311).slice(0, 10);
  return index % 5 === 0 ? `${base}-00${(index % 9) + 1}` : base;
}

/** 87 applications so paging, every tab and every SLA state can be tried. */
const APPLICATIONS: OrganizerApplicationRowDto[] = Array.from({ length: 87 }, (_, index) => {
  const source = LEGAL_NAMES[index % LEGAL_NAMES.length];
  const status = STATUS_CYCLE[index % STATUS_CYCLE.length];
  // Submitted between 5 working days ago and 2 hours ago, spread over the list.
  const submittedMs = LOAD_TIME - ((index * 37) % 120) * HOUR_MS - 2 * HOUR_MS;
  const isOpen = status === "SUBMITTED" || status === "REVIEWING";
  const assignee =
    status === "REVIEWING" ? (index % 2 === 0 ? MOCK_CURRENT_ADMIN : OTHER_ADMIN) : null;
  // Tells repeated sample names apart without reading like a submission number.
  const suffix = index >= LEGAL_NAMES.length ? ` (mẫu ${Math.floor(index / LEGAL_NAMES.length) + 1})` : "";
  return {
    id: `0a${String(index).padStart(2, "0")}c3e1-7b2d-4f5a-9e8c-1d6b3f0a${String(4000 + index)}`,
    legal_name: `${source.name}${suffix}`,
    org_type: source.type,
    tax_code: taxCodeFor(index, source.type),
    submitted_at: new Date(submittedMs).toISOString(),
    sla_due_at: isOpen
      ? new Date(addWorkingDays(submittedMs, SYSTEM_PARAMETERS.organizer_application_sla_business_days)).toISOString()
      : null,
    status,
    assignee,
    submission_count: index % 7 === 3 ? 2 : 1,
    previous_assignee: index % 7 === 3 ? OTHER_ADMIN : null,
    contact_email: `lienhe.${index + 1}@example.vn`,
  };
});

export type AssigneeFilter = "all" | "mine" | "others" | "unassigned";

export type ApplicationSortKey = "slaDueAt" | "submittedAt" | "legalName";

export interface ApplicationListQuery {
  status: Exclude<OrganizerApplicationStatus, "DRAFT">;
  keyword: string;
  type: OrganizationType | null;
  fromDate?: string | null;
  toDate?: string | null;
  assignee?: AssigneeFilter | null;
  sort: ApplicationSortKey;
  direction: "asc" | "desc";
  page: number;
  pageSize: number;
}

const COMPARATORS: Record<ApplicationSortKey, (a: OrganizerApplicationRowDto, b: OrganizerApplicationRowDto) => number> = {
  // Records without a deadline go last whatever the direction is reversed into.
  slaDueAt: (a, b) => (a.sla_due_at ?? "9999").localeCompare(b.sla_due_at ?? "9999"),
  submittedAt: (a, b) => a.submitted_at.localeCompare(b.submitted_at),
  legalName: (a, b) => a.legal_name.localeCompare(b.legal_name, "vi"),
};

/**
 * Mock of `GET /api/v1/admin/organizer-applications?status=&q=&type=&sort=&page=&page_size=`.
 * `meta.counts_by_status` holds the tab counts for the current keyword and type filters.
 */
export function mockListOrganizerApplications(
  query: ApplicationListQuery,
): ApiResponse<OrganizerApplicationRowDto[], OrganizerApplicationListMeta> {
  assertMockSession();
  const filtered = APPLICATIONS.filter(
    (row) =>
      (!query.keyword || matchesSearchTerm(row.legal_name, query.keyword) || matchesSearchTerm(row.tax_code, query.keyword)) &&
      (!query.type || row.org_type === query.type) &&
      (!query.fromDate || row.submitted_at.slice(0, 10) >= query.fromDate) &&
      (!query.toDate || row.submitted_at.slice(0, 10) <= query.toDate) &&
      (!query.assignee ||
        query.assignee === "all" ||
        (query.assignee === "mine" && row.assignee?.account_id === MOCK_CURRENT_ADMIN.account_id) ||
        (query.assignee === "others" && !!row.assignee && row.assignee.account_id !== MOCK_CURRENT_ADMIN.account_id) ||
        (query.assignee === "unassigned" && row.assignee === null)),
  );
  const counts = { SUBMITTED: 0, REVIEWING: 0, NEEDS_INFO: 0, APPROVED: 0, REJECTED: 0, EXPIRED: 0 };
  filtered.forEach((row) => {
    if (row.status !== "DRAFT") counts[row.status] += 1;
  });
  const factor = query.direction === "asc" ? 1 : -1;
  const rows = filtered
    .filter((row) => row.status === query.status)
    .sort((a, b) => COMPARATORS[query.sort](a, b) * factor);
  const start = (query.page - 1) * query.pageSize;
  return {
    data: rows.slice(start, start + query.pageSize),
    meta: {
      total: rows.length,
      page: query.page,
      page_size: query.pageSize,
      has_next: start + query.pageSize < rows.length,
      counts_by_status: counts,
    },
  };
}

/** Settlement rows with refunds and a cancelled-event debt, for the money cells. */
export interface SettlementRowDto {
  id: string;
  event_name: string;
  organization_name: string;
  payout_due_at: string;
  refunded_amount: number;
  org_net_amount: number;
  status: SettlementStatus;
}

export const MOCK_SETTLEMENTS: SettlementRowDto[] = [
  {
    id: "5b1e9c27-4d3a-4f86-a2e0-7c9d1b6f3e51",
    event_name: "Đêm nhạc Trịnh Công Sơn - Hát cho quê hương Việt Nam",
    organization_name: "Sân Khấu Việt",
    payout_due_at: "2026-10-24T10:00:00Z",
    refunded_amount: -18_450_000,
    org_net_amount: 1_284_316_500,
    status: "CALCULATED",
  },
  {
    id: "c8a3f15d-2e7b-4c94-b6d1-0f5e8a2c7d63",
    event_name: "Hội thảo chuyển đổi số miền Trung",
    organization_name: "Ariyana Events",
    payout_due_at: "2026-10-21T10:00:00Z",
    refunded_amount: 0,
    org_net_amount: 46_731_200,
    status: "ON_HOLD",
  },
  {
    id: "e2f7b4a9-6c1d-48e3-9a5b-3d8c0e6f1a72",
    event_name: "Giải chạy đêm Cần Thơ 2026",
    organization_name: "Marathon Cửu Long",
    payout_due_at: "2026-10-30T10:00:00Z",
    refunded_amount: -612_000_000,
    org_net_amount: -14_872_300,
    status: "APPROVED",
  },
  {
    id: "17d4c9e2-8b5f-4a36-b0c7-5e2a9f1d8b04",
    event_name: "Phòng trà cuối tuần: Những bản tình ca bất hủ",
    organization_name: "Phòng trà Bến Thành",
    payout_due_at: "2026-10-09T10:00:00Z",
    refunded_amount: -1_250_000,
    org_net_amount: 87_904_750,
    status: "PAID",
  },
  {
    id: "93b6e0f8-1a4c-4d72-8e59-6f3b7c2d0a95",
    event_name: "Liveshow kỷ niệm 20 năm ca hát - Những khúc tình ca còn mãi với thời gian và khán giả Thủ đô",
    organization_name: "Hồ Gươm Live",
    payout_due_at: "2026-10-27T10:00:00Z",
    refunded_amount: -96_300_000,
    org_net_amount: 3_516_282_400,
    status: "PARTIALLY_PAID",
  },
];

/** Applications by id, for the quick-look drawer. */
export function mockGetOrganizerApplication(id: string): ApiResponse<OrganizerApplicationRowDto | null> {
  assertMockSession();
  return { data: APPLICATIONS.find((row) => row.id === id) ?? null, meta: {} };
}

/** In-memory audit logs per record, newest first, so actions taken on the dev page show up. */
const AUDIT_LOGS = new Map<string, AuditEntryDto[]>();

/** Starting history of a record; the supplement round appears only on resubmitted applications. */
function seedAuditLog(recordId: string): AuditEntryDto[] {
  const start: AuditEntryDto = {
    id: `${recordId}-1`,
    occurred_at: new Date(LOAD_TIME - 6 * 24 * HOUR_MS).toISOString(),
    actor: null,
    action: "Bắt đầu tính hạn xử lý 2 ngày làm việc",
    note: null,
  };
  const submissionCount = APPLICATIONS.find((row) => row.id === recordId)?.submission_count ?? 1;
  if (submissionCount < 2) return [start];
  return [
    {
      id: `${recordId}-3`,
      occurred_at: new Date(LOAD_TIME - 26 * HOUR_MS).toISOString(),
      actor: { account_id: "8f2c", name: "Trần Minh Nhật" },
      action: "Nộp lại hồ sơ sau bổ sung (lần nộp 2)",
      note: null,
    },
    {
      id: `${recordId}-2`,
      occurred_at: new Date(LOAD_TIME - 5 * 24 * HOUR_MS).toISOString(),
      actor: OTHER_ADMIN,
      action: "Yêu cầu bổ sung: Ảnh CCCD mặt sau",
      note: "Ảnh mặt sau bị lóa, không đọc được ngày cấp. Chụp lại dưới ánh sáng đều.",
    },
    start,
  ];
}

function auditLogOf(recordId: string): AuditEntryDto[] {
  const existing = AUDIT_LOGS.get(recordId);
  if (existing) return existing;
  const seeded = seedAuditLog(recordId);
  AUDIT_LOGS.set(recordId, seeded);
  return seeded;
}

/** Records an admin action in the mock audit log (the gateway does this on every decision). */
export function appendMockAuditEntry(recordId: string, action: string, note: string | null): void {
  auditLogOf(recordId).unshift({
    id: `${recordId}-${Date.now()}`,
    occurred_at: new Date().toISOString(),
    actor: MOCK_CURRENT_ADMIN,
    action,
    note,
  });
}

/** Mock of `GET /api/v1/admin/audit-logs?record_id=`. */
export function mockGetAuditLog(recordId: string): ApiResponse<AuditEntryDto[]> {
  assertMockSession();
  return { data: [...auditLogOf(recordId)], meta: {} };
}

function documentSvg(title: string, lines: string[], rotate: boolean): string {
  const [width, height] = rotate ? [560, 860] : [860, 540];
  const text = lines
    .map((line, index) => `<text x="40" y="${150 + index * 44}" font-size="26" fill="#16181D">${line}</text>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#FFFFFF" stroke="#B4BAC5" stroke-width="4"/><text x="40" y="80" font-size="30" font-weight="600" fill="#16181D">${title}</text>${text}<text x="40" y="${height - 40}" font-size="20" fill="#646A77">Bản mô phỏng dùng cho môi trường phát triển</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/**
 * Mock of `POST /api/v1/admin/document-views` with `{ record_id }`: returns short-lived URLs of
 * each document side and records the viewing in the audit log, as the gateway must.
 */
export function mockOpenDocuments(recordId: string): ApiResponse<DocumentPageDto[]> {
  assertMockSession();
  appendMockAuditEntry(recordId, "Mở xem giấy tờ (CCCD hai mặt, giấy chứng nhận đăng ký)", null);
  return {
    data: [
      {
        id: "id-front",
        label: "CCCD mặt trước",
        url: documentSvg("CĂN CƯỚC CÔNG DÂN", ["Số: 079 094 012 345", "Họ và tên: LÊ VĂN THÀNH", "Ngày sinh: 14/03/1994"], false),
      },
      {
        id: "id-back",
        label: "CCCD mặt sau",
        url: documentSvg("Mặt sau", ["Ngày cấp: 02/06/2021", "Nơi cấp: Cục Cảnh sát QLHC về TTXH"], false),
      },
      {
        id: "registration",
        label: "Giấy chứng nhận đăng ký hộ kinh doanh",
        url: documentSvg("GIẤY CHỨNG NHẬN", ["Đăng ký hộ kinh doanh", "Tên: Phòng trà Bến Thành", "Mã số: 41H8034567"], true),
      },
    ],
    meta: {},
  };
}

export type ApplicationDecision =
  | { kind: "claim" }
  | { kind: "release" }
  | { kind: "approve" }
  | { kind: "requestInfo"; fields: string[]; note: string }
  | { kind: "reject"; reasonLabel: string; note: string };

const DECISION_LOG: Record<ApplicationDecision["kind"], string> = {
  claim: "Nhận xử lý hồ sơ",
  release: "Trả hồ sơ về hàng đợi",
  approve: "Duyệt hồ sơ, kích hoạt tổ chức",
  requestInfo: "Yêu cầu bổ sung",
  reject: "Từ chối hồ sơ",
};

/**
 * Mock of the decision endpoints on one application:
 * `POST /api/v1/admin/organizer-applications/{id}/claim|release|approve|supplement-requests|rejections`.
 */
export function mockDecideApplication(recordId: string, decision: ApplicationDecision): ApiResponse<null> {
  const row = APPLICATIONS.find((r) => r.id === recordId);
  if (row) {
    if (decision.kind === "claim") {
      row.assignee = MOCK_CURRENT_ADMIN;
      row.status = "REVIEWING";
    } else if (decision.kind === "release") {
      row.assignee = null;
      row.status = "SUBMITTED";
    } else if (decision.kind === "approve") {
      row.status = "APPROVED";
    } else if (decision.kind === "requestInfo") {
      row.status = "NEEDS_INFO";
    } else if (decision.kind === "reject") {
      row.status = "REJECTED";
    }
  }
  assertMockSession();
  const note =
    decision.kind === "requestInfo"
      ? `${decision.fields.join(", ")}. ${decision.note}`
      : decision.kind === "reject"
        ? `${decision.reasonLabel}. ${decision.note}`
        : null;
  appendMockAuditEntry(recordId, DECISION_LOG[decision.kind], note);
  return { data: null, meta: {} };
}
