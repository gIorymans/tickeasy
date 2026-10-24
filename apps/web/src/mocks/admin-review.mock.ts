import { addWorkingDays } from "@/lib/admin/sla";
import { matchesSearchTerm } from "@/lib/admin/search-match";
import type { ApiResponse } from "@/lib/api/types";
import type {
  AuditEntryDto,
  DocumentPageDto,
  OrganizationType,
  OrganizerApplicationListMeta,
  OrganizerApplicationDetailDto,
  OrganizerApplicationRowDto,
  OrganizerApplicationStatus,
  OrganizerApplicationSubmissionDto,
  SettlementStatus,
  SystemParametersDto,
} from "@/types/admin";
import { assertMockSession } from "./session.mock";
import { getSystemParameterValues } from "./system-parameters-store.mock";

/**
 * Mocks behind the shared admin components (ADMIN_TASKS.md TASK 02), shown on the dev page
 * `/admin/dev-components`. Data is generated once per page load around the current time, so SLA
 * deadlines cover every state (due, due soon, overdue).
 */

/** Account id of the mock platform admin (see `admin.mock.ts`), used for "Bạn đang xử lý". */
export const MOCK_CURRENT_ADMIN = { account_id: "2c8e4b17-9f3a-4d6e-b1c5-7a0d3e9f6b42", name: "Lê Hoàng Phương Thảo" };
const OTHER_ADMIN = { account_id: "a41d7e93-5c2b-4f8a-9e16-3b7c0d5f2a84", name: "Trương Quốc Huy" };

/** Below this much working time left, an SLA shows as "due soon" (not edited on screen yet). */
const SLA_DUE_SOON_HOURS = 24;

/** Mock of `GET /api/v1/admin/system-parameters`; values come from the screen of TASK 19. */
export function mockGetSystemParameters(): ApiResponse<SystemParametersDto> {
  assertMockSession();
  const values = getSystemParameterValues();
  return {
    data: {
      organizer_application_sla_business_days: values.organizer_application_sla_business_days,
      sla_due_soon_hours: SLA_DUE_SOON_HOURS,
      supplement_deadline_days: values.supplement_deadline_days,
      supplement_reminder_days: values.supplement_reminder_days,
      invitation_expiry_days: values.invitation_expiry_days,
    },
    meta: {},
  };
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
      ? new Date(addWorkingDays(submittedMs, getSystemParameterValues().organizer_application_sla_business_days)).toISOString()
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

/** Helper to enrich row into full detail for review page (TASK 05). */
export function buildApplicationDetail(row: OrganizerApplicationRowDto): OrganizerApplicationDetailDto {
  const isBusiness = row.org_type === "BUSINESS";
  const representativeName = isBusiness
    ? "Lê Văn Thành"
    : row.legal_name.replace(/^(Hộ kinh doanh|Công ty|Trần|Nguyễn|Phan|Lý)\s*/i, "") || row.legal_name;
  const submissions: OrganizerApplicationSubmissionDto[] = [];

  if (row.submission_count > 1) {
    submissions.push({
      round: row.submission_count,
      submitted_at: row.submitted_at,
    });
    submissions.push({
      round: 1,
      submitted_at: new Date(new Date(row.submitted_at).getTime() - 5 * 24 * HOUR_MS).toISOString(),
      reviewed_at: new Date(new Date(row.submitted_at).getTime() - 3 * 24 * HOUR_MS).toISOString(),
      reviewed_by: row.previous_assignee ?? OTHER_ADMIN,
      requested_fields: ["CCCD mặt sau", "Số tài khoản"],
      note: "Ảnh mặt sau CCCD bị lóa, không đọc được ngày cấp. Đề nghị chụp lại rõ nét và kiểm tra lại thông tin tài khoản.",
    });
  } else {
    submissions.push({
      round: 1,
      submitted_at: row.submitted_at,
    });
  }

  return {
    ...row,
    representative_name: representativeName,
    representative_id_number: "079 094 012 345",
    contact_address: isBusiness
      ? "Tầng 5, Tòa nhà Văn phòng Bitexco, 2 Hải Triều, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh"
      : "128/4 Bàn Cờ, Phường 3, Quận 3, TP. Hồ Chí Minh",
    contact_phone: "0901 234 567",
    contact_phone_verified: true,
    bank_name: "Ngân hàng TMCP Ngoại thương Việt Nam (Vietcombank) - Chi nhánh TP. Hồ Chí Minh",
    bank_account_number: "0071001234567",
    bank_account_holder: row.legal_name.toUpperCase(),
    display_name:
      row.legal_name
        .replace(/^(Công ty TNHH|Công ty Cổ phần|Công ty Trách nhiệm Hữu hạn Một Thành viên|Hộ kinh doanh)\s*/i, "")
        .trim() || row.legal_name,
    description: "Đơn vị chuyên tổ chức các chương trình biểu diễn nghệ thuật, âm nhạc và sự kiện văn hóa chất lượng cao.",
    logo_url: null,
    contract_terms_version: "v1.2 (2026)",
    contract_accepted_at: row.submitted_at,
    contract_accepted_by: row.contact_email,
    submissions,
  };
}

/** Applications by id, returning full detail (TASK 05). */
export function mockGetOrganizerApplication(id: string): ApiResponse<OrganizerApplicationDetailDto | null> {
  assertMockSession();
  const row = APPLICATIONS.find((r) => r.id === id);
  return { data: row ? buildApplicationDetail(row) : null, meta: {} };
}

/** In-memory audit logs per record, newest first, so actions taken on the dev page show up. */
const AUDIT_LOGS = new Map<string, AuditEntryDto[]>();

/** Starting history of a record; the supplement round appears only on resubmitted applications. */
function seedAuditLog(recordId: string): AuditEntryDto[] {
  // Debts and organizations seed their own history in admin-debts.mock.ts and
  // admin-organizations.mock.ts.
  if (recordId.startsWith("debt-") || recordId.startsWith("org-")) return [];
  if (recordId.startsWith("stl-")) {
    return [
      {
        id: `${recordId}-init`,
        occurred_at: new Date(LOAD_TIME - 3 * 24 * HOUR_MS).toISOString(),
        actor: null,
        action: "Hệ thống tự động kết xuất dữ liệu đối soát kỳ D+3",
        note: "Đối soát tự động từ các giao dịch đơn hàng và lượt quét vé hoàn tất.",
      },
    ];
  }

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

/**
 * Starts the audit log of a record with its own seeded history instead of the review default.
 * Does nothing once the log exists, so entries added during the session are kept.
 */
export function seedMockAuditLog(recordId: string, entries: AuditEntryDto[]): void {
  if (!AUDIT_LOGS.has(recordId)) AUDIT_LOGS.set(recordId, entries);
}

export function auditLogOf(recordId: string): AuditEntryDto[] {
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
  const row = APPLICATIONS.find((r) => r.id === recordId);
  const isBusiness = row?.org_type === "BUSINESS";
  appendMockAuditEntry(
    recordId,
    `Mở xem giấy tờ (${isBusiness ? "CCCD hai mặt người đại diện, Giấy chứng nhận đăng ký doanh nghiệp" : "CCCD hai mặt, Giấy chứng nhận đăng ký hộ kinh doanh"})`,
    null,
  );
  return {
    data: [
      {
        id: "id-front",
        label: isBusiness ? "CCCD người đại diện (mặt trước)" : "CCCD mặt trước",
        url: documentSvg(
          "CĂN CƯỚC CÔNG DÂN",
          ["Số: 079 094 012 345", `Họ và tên: ${isBusiness ? "LÊ VĂN THÀNH" : row?.legal_name.toUpperCase() ?? "LÊ VĂN THÀNH"}`, "Ngày sinh: 14/03/1994"],
          false,
        ),
      },
      {
        id: "id-back",
        label: isBusiness ? "CCCD người đại diện (mặt sau)" : "CCCD mặt sau",
        url: documentSvg("Mặt sau", ["Ngày cấp: 02/06/2021", "Nơi cấp: Cục Cảnh sát QLHC về TTXH"], false),
      },
      {
        id: "registration",
        label: isBusiness ? "Giấy chứng nhận đăng ký doanh nghiệp" : "Giấy chứng nhận đăng ký hộ kinh doanh",
        url: documentSvg(
          isBusiness ? "ĐĂNG KÝ DOANH NGHIỆP" : "ĐĂNG KÝ HỘ KINH DOANH",
          [
            isBusiness ? "Giấy chứng nhận ĐKDN" : "Đăng ký hộ kinh doanh",
            `Tên: ${row?.legal_name ?? "Đơn vị"}`,
            `Mã số: ${row?.tax_code ?? "0314567890"}`,
          ],
          true,
        ),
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
      if (recordId === "0a84c3e1-7b2d-4f5a-9e8c-1d6b3f0a4084" || recordId === "0a85c3e1-7b2d-4f5a-9e8c-1d6b3f0a4085") {
        throw new Error("Người nộp đã gia nhập tổ chức khác.");
      }
      if (recordId === "0a86c3e1-7b2d-4f5a-9e8c-1d6b3f0a4086") {
        throw new Error("Mã số thuế trùng tổ chức đang hoạt động.");
      }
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
