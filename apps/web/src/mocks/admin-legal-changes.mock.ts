import { matchesSearchTerm } from "@/lib/admin/search-match";
import { addWorkingDays } from "@/lib/admin/sla";
import { getSystemParameterValues } from "./system-parameters-store.mock";
import type { ApiResponse } from "@/lib/api/types";
import type {
  DocumentPageDto,
  LegalChangeDetailDto,
  LegalChangeListMeta,
  LegalChangeRowDto,
  LegalChangeStatus,
  LegalChangeType,
  OrganizerApplicationSubmissionDto,
} from "@/types/admin";
import {
  appendMockAuditEntry,
  MOCK_CURRENT_ADMIN,
  type ApplicationDecision,
  type AssigneeFilter,
} from "./admin-review.mock";
import { assertMockSession } from "./session.mock";

const OTHER_ADMIN = { account_id: "a41d7e93-5c2b-4f8a-9e16-3b7c0d5f2a84", name: "Trương Quốc Huy" };
const THIRD_ADMIN = { account_id: "f83b2a19-4e6c-4b72-9d3a-5f1e8c0b2d71", name: "Đặng Minh Tâm" };

const HOUR_MS = 3_600_000;
const LOAD_TIME = Date.now();

export type LegalChangeSortKey = "slaDueAt" | "submittedAt" | "legalName";

export interface LegalChangeListQuery {
  status: LegalChangeStatus;
  keyword: string;
  changeType?: LegalChangeType | null;
  fromDate?: string | null;
  toDate?: string | null;
  assignee?: AssigneeFilter | null;
  sort: LegalChangeSortKey;
  direction: "asc" | "desc";
  page: number;
  pageSize: number;
}

interface MockOrgTemplate {
  legal_name: string;
  tax_code: string;
  contact_email: string;
  current: {
    legal_name: string;
    representative_name: string;
    representative_id_number: string;
    contact_address: string;
    bank_name: string;
    bank_account_number: string;
    bank_account_holder: string;
  };
  proposed: {
    legal_name: string;
    representative_name: string;
    representative_id_number: string;
    contact_address: string;
    bank_name: string;
    bank_account_number: string;
    bank_account_holder: string;
  };
  change_type: LegalChangeType;
  reason: string;
  otp_channel: "SMS" | "EMAIL";
  has_pending_settlement: boolean;
  pending_settlement_count?: number;
}

const TEMPLATES: MockOrgTemplate[] = [
  {
    legal_name: "Công ty TNHH Truyền thông và Giải trí Sân Khấu Việt",
    tax_code: "0315482910",
    contact_email: "taichinh@sankhauviet.vn",
    change_type: "PAYOUT_ACCOUNT",
    reason: "Chuyển sang tài khoản thanh toán chuyên dụng của công ty tại MB Bank để đối soát dòng tiền sự kiện tách biệt với chi phí vận hành.",
    otp_channel: "SMS",
    has_pending_settlement: true,
    pending_settlement_count: 1,
    current: {
      legal_name: "Công ty TNHH Truyền thông và Giải trí Sân Khấu Việt",
      representative_name: "Lê Văn Thành",
      representative_id_number: "079094012345",
      contact_address: "Tầng 5, Tòa nhà Sài Gòn Tower, 29 Lê Duẩn, P. Bến Nghé, Quận 1, TP. Hồ Chí Minh",
      bank_name: "Vietcombank - CN Tân Định",
      bank_account_number: "0071001234567",
      bank_account_holder: "CONG TY TNHH TT VA GT SAN KHAU VIET",
    },
    proposed: {
      legal_name: "Công ty TNHH Truyền thông và Giải trí Sân Khấu Việt",
      representative_name: "Lê Văn Thành",
      representative_id_number: "079094012345",
      contact_address: "Tầng 5, Tòa nhà Sài Gòn Tower, 29 Lê Duẩn, P. Bến Nghé, Quận 1, TP. Hồ Chí Minh",
      bank_name: "MB Bank - CN Sài Gòn",
      bank_account_number: "0987654321098",
      bank_account_holder: "CONG TY TNHH TRUYEN THONG VA GIAI TRI SAN KHAU VIET",
    },
  },
  {
    legal_name: "Công ty Cổ phần Sự kiện Ariyana Đà Nẵng",
    tax_code: "0401892341",
    contact_email: "phapche@ariyana.com.vn",
    change_type: "REPRESENTATIVE",
    reason: "Bổ nhiệm Tổng Giám đốc mới làm người đại diện theo pháp luật theo Nghị quyết ĐHĐCĐ số 08/2026/NQ-ĐHĐCĐ.",
    otp_channel: "EMAIL",
    has_pending_settlement: false,
    current: {
      legal_name: "Công ty Cổ phần Sự kiện Ariyana Đà Nẵng",
      representative_name: "Trần Hữu Nam",
      representative_id_number: "048085001234",
      contact_address: "107 Võ Nguyên Giáp, P. Khuê Mỹ, Q. Ngũ Hành Sơn, TP. Đà Nẵng",
      bank_name: "VietinBank - CN Đà Nẵng",
      bank_account_number: "110002345678",
      bank_account_holder: "CONG TY CP SU KIEN ARIYANA DA NANG",
    },
    proposed: {
      legal_name: "Công ty Cổ phần Sự kiện Ariyana Đà Nẵng",
      representative_name: "Nguyễn Hoàng Anh",
      representative_id_number: "048092005678",
      contact_address: "107 Võ Nguyên Giáp, P. Khuê Mỹ, Q. Ngũ Hành Sơn, TP. Đà Nẵng",
      bank_name: "VietinBank - CN Đà Nẵng",
      bank_account_number: "110002345678",
      bank_account_holder: "CONG TY CP SU KIEN ARIYANA DA NANG",
    },
  },
  {
    legal_name: "Công ty TNHH Kịch nói Tuổi Trẻ Sài Gòn",
    tax_code: "0316789012",
    contact_email: "dieuhanh@kichnoituoitre.com",
    change_type: "COMBINED",
    reason: "Đổi tên công ty, chuyển địa chỉ trụ sở văn phòng và thay đổi người đại diện theo Giấy chứng nhận ĐKDN thay đổi lần thứ 4.",
    otp_channel: "SMS",
    has_pending_settlement: true,
    pending_settlement_count: 2,
    current: {
      legal_name: "Công ty TNHH Kịch nói Tuổi Trẻ Sài Gòn",
      representative_name: "Phạm Quang Khải",
      representative_id_number: "079088009876",
      contact_address: "144 Đinh Tiên Hoàng, P. Đa Kao, Quận 1, TP. Hồ Chí Minh",
      bank_name: "Techcombank - CN Sài Gòn",
      bank_account_number: "19034567890123",
      bank_account_holder: "CONG TY TNHH KICH NOI TUOI TRE SAI GON",
    },
    proposed: {
      legal_name: "Công ty TNHH Nghệ thuật và Kịch nói Tuổi Trẻ Sài Gòn",
      representative_name: "Lê Thu Hà",
      representative_id_number: "079188004567",
      contact_address: "Tầng 4, Tòa nhà Saigon Arts, 215 Điện Biên Phủ, Phường Võ Thị Sáu, Quận 3, TP. Hồ Chí Minh",
      bank_name: "VPBank - CN Bến Thành",
      bank_account_number: "98877665544",
      bank_account_holder: "CONG TY TNHH NGHE THUAT VA KICH NOI TUOI TRE SAI GON",
    },
  },
  {
    legal_name: "Hộ kinh doanh Phòng trà Bến Thành",
    tax_code: "8345210987",
    contact_email: "nguyenvanan.benthanh@gmail.com",
    change_type: "PAYOUT_ACCOUNT",
    reason: "Cập nhật số tài khoản mới chính chủ tại ACB để đồng bộ thanh toán QR VietQR.",
    otp_channel: "SMS",
    has_pending_settlement: false,
    current: {
      legal_name: "Hộ kinh doanh Phòng trà Bến Thành",
      representative_name: "Nguyễn Văn An",
      representative_id_number: "079082001122",
      contact_address: "28 Nguyễn Trãi, P. Bến Thành, Quận 1, TP. Hồ Chí Minh",
      bank_name: "Sacombank - CN Bến Thành",
      bank_account_number: "060123456789",
      bank_account_holder: "NGUYEN VAN AN",
    },
    proposed: {
      legal_name: "Hộ kinh doanh Phòng trà Bến Thành",
      representative_name: "Nguyễn Văn An",
      representative_id_number: "079082001122",
      contact_address: "28 Nguyễn Trãi, P. Bến Thành, Quận 1, TP. Hồ Chí Minh",
      bank_name: "ACB - CN Sài Gòn",
      bank_account_number: "2233445588",
      bank_account_holder: "NGUYEN VAN AN",
    },
  },
  {
    legal_name: "Công ty Cổ phần Thể thao Marathon Cửu Long",
    tax_code: "1801654321",
    contact_email: "info@cuulongmarathon.vn",
    change_type: "LEGAL_INFO",
    reason: "Cập nhật địa chỉ trụ sở chính sang văn phòng mới theo biên bản họp HĐQT.",
    otp_channel: "EMAIL",
    has_pending_settlement: false,
    current: {
      legal_name: "Công ty Cổ phần Thể thao Marathon Cửu Long",
      representative_name: "Võ Minh Trí",
      representative_id_number: "092080003344",
      contact_address: "45 đường 30 Tháng 4, P. An Lạc, Q. Ninh Kiều, TP. Cần Thơ",
      bank_name: "BIDV - CN Cần Thơ",
      bank_account_number: "74110000123456",
      bank_account_holder: "CONG TY CP THE THAO MARATHON CUU LONG",
    },
    proposed: {
      legal_name: "Công ty Cổ phần Thể thao Marathon Cửu Long",
      representative_name: "Võ Minh Trí",
      representative_id_number: "092080003344",
      contact_address: "Tòa nhà Mekong Landmark, 12 Hòa Bình, P. Tân An, Q. Ninh Kiều, TP. Cần Thơ",
      bank_name: "BIDV - CN Cần Thơ",
      bank_account_number: "74110000123456",
      bank_account_holder: "CONG TY CP THE THAO MARATHON CUU LONG",
    },
  },
  {
    legal_name: "Công ty TNHH Âm nhạc Gió Bấc",
    tax_code: "0108924510",
    contact_email: "contact@giobacmusic.vn",
    change_type: "PAYOUT_ACCOUNT",
    reason: "Thay đổi tài khoản nhận thanh toán vé sang Techcombank.",
    otp_channel: "EMAIL",
    has_pending_settlement: true,
    pending_settlement_count: 1,
    current: {
      legal_name: "Công ty TNHH Âm nhạc Gió Bấc",
      representative_name: "Bùi Thanh Phong",
      representative_id_number: "001091004455",
      contact_address: "18 Tràng Thi, P. Hàng Trống, Q. Hoàn Kiếm, TP. Hà Nội",
      bank_name: "Vietcombank - CN Hoàn Kiếm",
      bank_account_number: "0011004455667",
      bank_account_holder: "CONG TY TNHH AM NHAC GIO BAC",
    },
    proposed: {
      legal_name: "Công ty TNHH Âm nhạc Gió Bấc",
      representative_name: "Bùi Thanh Phong",
      representative_id_number: "001091004455",
      contact_address: "18 Tràng Thi, P. Hàng Trống, Q. Hoàn Kiếm, TP. Hà Nội",
      bank_name: "Techcombank - CN Hoàn Kiếm",
      bank_account_number: "19133445566778",
      bank_account_holder: "CONG TY TNHH AM NHAC GIO BAC",
    },
  },
  {
    legal_name: "Công ty TNHH Một Thành viên Hồ Gươm Show",
    tax_code: "0109876543",
    contact_email: "lienhe@hoguomshow.vn",
    change_type: "REPRESENTATIVE",
    reason: "Chủ tịch công ty chuyển giao vị trí Giám đốc cho nhân sự mới theo Quyết định số 12/QĐ-HGS.",
    otp_channel: "SMS",
    has_pending_settlement: false,
    current: {
      legal_name: "Công ty TNHH Một Thành viên Hồ Gươm Show",
      representative_name: "Đinh Xuân Bách",
      representative_id_number: "001086007788",
      contact_address: "54 Hàng Trống, P. Hàng Trống, Q. Hoàn Kiếm, TP. Hà Nội",
      bank_name: "Agribank - CN Hà Nội",
      bank_account_number: "1500205123456",
      bank_account_holder: "CONG TY TNHH MTV HO GUOM SHOW",
    },
    proposed: {
      legal_name: "Công ty TNHH Một Thành viên Hồ Gươm Show",
      representative_name: "Phan Mỹ Linh",
      representative_id_number: "001194002233",
      contact_address: "54 Hàng Trống, P. Hàng Trống, Q. Hoàn Kiếm, TP. Hà Nội",
      bank_name: "Agribank - CN Hà Nội",
      bank_account_number: "1500205123456",
      bank_account_holder: "CONG TY TNHH MTV HO GUOM SHOW",
    },
  },
  {
    legal_name: "Hộ kinh doanh Workshop Gốm Mộc",
    tax_code: "8123456789",
    contact_email: "gommoc.workshop@gmail.com",
    change_type: "LEGAL_INFO",
    reason: "Cập nhật lại tên hộ kinh doanh và địa điểm xưởng gốm theo đăng ký hộ kinh doanh mới cấp.",
    otp_channel: "SMS",
    has_pending_settlement: false,
    current: {
      legal_name: "Hộ kinh doanh Workshop Gốm Mộc",
      representative_name: "Hoàng Minh Châu",
      representative_id_number: "031093005566",
      contact_address: "Thôn 2, Xã Bát Tràng, Huyện Gia Lâm, TP. Hà Nội",
      bank_name: "VietinBank - CN Gia Lâm",
      bank_account_number: "101867654321",
      bank_account_holder: "HOANG MINH CHAU",
    },
    proposed: {
      legal_name: "Hộ kinh doanh Không gian Sáng tạo Gốm Mộc Bát Tràng",
      representative_name: "Hoàng Minh Châu",
      representative_id_number: "031093005566",
      contact_address: "Số 88 Phố Gốm, Xã Bát Tràng, Huyện Gia Lâm, TP. Hà Nội",
      bank_name: "VietinBank - CN Gia Lâm",
      bank_account_number: "101867654321",
      bank_account_holder: "HOANG MINH CHAU",
    },
  },
];

const STATUS_PATTERN: LegalChangeStatus[] = [
  "SUBMITTED",
  "REVIEWING",
  "SUBMITTED",
  "NEEDS_INFO",
  "REVIEWING",
  "APPROVED",
  "SUBMITTED",
  "REJECTED",
];

export const LEGAL_CHANGES: LegalChangeDetailDto[] = Array.from({ length: 42 }, (_, index) => {
  const tpl = TEMPLATES[index % TEMPLATES.length];
  const status = index === 0 ? "SUBMITTED" : index === 1 ? "REVIEWING" : STATUS_PATTERN[index % STATUS_PATTERN.length];
  const isOpen = status === "SUBMITTED" || status === "REVIEWING";
  const suffix = index >= TEMPLATES.length ? ` (chi nhánh ${Math.floor(index / TEMPLATES.length) + 1})` : "";
  const submittedMs = LOAD_TIME - ((index * 29) % 110) * HOUR_MS - 2 * HOUR_MS;
  const isPendingSettlement = index === 0 ? true : index % 5 === 0;

  const assignee =
    status === "REVIEWING"
      ? index % 3 === 0
        ? MOCK_CURRENT_ADMIN
        : index % 3 === 1
          ? OTHER_ADMIN
          : THIRD_ADMIN
      : null;

  const submissionCount = index % 6 === 3 ? 2 : 1;
  const previousAssignee = submissionCount > 1 ? OTHER_ADMIN : null;

  const submissions: OrganizerApplicationSubmissionDto[] = [];
  if (submissionCount > 1) {
    submissions.push({
      round: 2,
      submitted_at: new Date(submittedMs).toISOString(),
    });
    submissions.push({
      round: 1,
      submitted_at: new Date(submittedMs - 5 * 24 * HOUR_MS).toISOString(),
      reviewed_at: new Date(submittedMs - 3 * 24 * HOUR_MS).toISOString(),
      reviewed_by: OTHER_ADMIN,
      requested_fields: ["Giấy tờ chứng minh", "Thông tin tài khoản ngân hàng"],
      note: "Vui lòng cung cấp Giấy chứng nhận ĐKDN bản chụp đủ 4 góc, rõ con dấu đỏ của Sở KH&ĐT.",
    });
  } else {
    submissions.push({
      round: 1,
      submitted_at: new Date(submittedMs).toISOString(),
    });
  }

  const id = `lc-${String(index + 1).padStart(3, "0")}-${String(3000 + index)}`;

  return {
    id,
    organization_id: `org-${String(100 + (index % 12)).padStart(3, "0")}`,
    legal_name: `${tpl.legal_name}${suffix}`,
    tax_code: tpl.tax_code,
    change_type: tpl.change_type,
    submitted_at: new Date(submittedMs).toISOString(),
    sla_due_at: isOpen
      ? new Date(addWorkingDays(submittedMs, getSystemParameterValues().organizer_application_sla_business_days)).toISOString()
      : null,
    status,
    assignee,
    has_pending_settlement: isPendingSettlement,
    pending_settlement_count: isPendingSettlement ? (index % 2 === 0 ? 1 : 2) : 0,
    submission_count: submissionCount,
    contact_email: tpl.contact_email,
    previous_assignee: previousAssignee,
    current_legal_name: `${tpl.current.legal_name}${suffix}`,
    current_representative_name: tpl.current.representative_name,
    current_representative_id_number: tpl.current.representative_id_number,
    current_contact_address: tpl.current.contact_address,
    current_bank_name: tpl.current.bank_name,
    current_bank_account_number: tpl.current.bank_account_number,
    current_bank_account_holder: tpl.current.bank_account_holder,
    proposed_legal_name: `${tpl.proposed.legal_name}${suffix}`,
    proposed_representative_name: tpl.proposed.representative_name,
    proposed_representative_id_number: tpl.proposed.representative_id_number,
    proposed_contact_address: tpl.proposed.contact_address,
    proposed_bank_name: tpl.proposed.bank_name,
    proposed_bank_account_number: tpl.proposed.bank_account_number,
    proposed_bank_account_holder: tpl.proposed.bank_account_holder,
    reason: tpl.reason,
    otp_channel: tpl.otp_channel,
    otp_verified_at: new Date(submittedMs - 10 * 60_000).toISOString(),
    submissions,
  };
});

const COMPARATORS: Record<LegalChangeSortKey, (a: LegalChangeRowDto, b: LegalChangeRowDto) => number> = {
  slaDueAt: (a, b) => (a.sla_due_at ?? "9999").localeCompare(b.sla_due_at ?? "9999"),
  submittedAt: (a, b) => a.submitted_at.localeCompare(b.submitted_at),
  legalName: (a, b) => a.legal_name.localeCompare(b.legal_name, "vi"),
};

/** Mock of `GET /api/v1/admin/legal-changes` */
export function mockListLegalChanges(
  query: LegalChangeListQuery,
): ApiResponse<LegalChangeRowDto[], LegalChangeListMeta> {
  assertMockSession();
  const filtered = LEGAL_CHANGES.filter(
    (row) =>
      (!query.keyword ||
        matchesSearchTerm(row.legal_name, query.keyword) ||
        matchesSearchTerm(row.tax_code, query.keyword)) &&
      (!query.changeType || row.change_type === query.changeType) &&
      (!query.fromDate || row.submitted_at.slice(0, 10) >= query.fromDate) &&
      (!query.toDate || row.submitted_at.slice(0, 10) <= query.toDate) &&
      (!query.assignee ||
        query.assignee === "all" ||
        (query.assignee === "mine" && row.assignee?.account_id === MOCK_CURRENT_ADMIN.account_id) ||
        (query.assignee === "others" && !!row.assignee && row.assignee.account_id !== MOCK_CURRENT_ADMIN.account_id) ||
        (query.assignee === "unassigned" && row.assignee === null)),
  );

  const counts: Record<LegalChangeStatus, number> = {
    SUBMITTED: 0,
    REVIEWING: 0,
    NEEDS_INFO: 0,
    APPROVED: 0,
    REJECTED: 0,
  };
  filtered.forEach((row) => {
    counts[row.status] += 1;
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

/** Mock of `GET /api/v1/admin/legal-changes/{id}` */
export function mockGetLegalChange(id: string): ApiResponse<LegalChangeDetailDto | null> {
  assertMockSession();
  const row = LEGAL_CHANGES.find((r) => r.id === id);
  return {
    data: row ? { ...row } : null,
    meta: {},
  };
}

function documentSvg(title: string, lines: string[], rotate: boolean): string {
  const [width, height] = rotate ? [560, 860] : [860, 540];
  const text = lines
    .map((line, index) => `<text x="40" y="${150 + index * 44}" font-size="24" fill="#16181D">${line}</text>`)
    .join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#FFFFFF" stroke="#B4BAC5" stroke-width="4"/><text x="40" y="80" font-size="28" font-weight="600" fill="#16181D">${title}</text>${text}<text x="40" y="${height - 40}" font-size="18" fill="#646A77">Bản mô phỏng Tickeasy Admin · Thay đổi pháp lý</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Mock of opening documents for a legal change record. */
export function mockOpenLegalChangeDocuments(recordId: string): ApiResponse<DocumentPageDto[]> {
  assertMockSession();
  const row = LEGAL_CHANGES.find((r) => r.id === recordId);
  appendMockAuditEntry(
    recordId,
    `Mở xem giấy tờ pháp lý mới (${row?.change_type ?? "Đề xuất thay đổi"})`,
    null,
  );

  const docs: DocumentPageDto[] = [];
  if (row?.change_type === "REPRESENTATIVE" || row?.change_type === "COMBINED") {
    docs.push(
      {
        id: "rep-front",
        label: "CCCD người đại diện mới (mặt trước)",
        url: documentSvg(
          "CĂN CƯỚC CÔNG DÂN (NGƯỜI ĐẠI DIỆN MỚI)",
          [
            `Họ và tên: ${row.proposed_representative_name.toUpperCase()}`,
            `Số: ${row.proposed_representative_id_number ?? "079094012345"}`,
            "Quốc tịch: Việt Nam",
          ],
          false,
        ),
      },
      {
        id: "rep-back",
        label: "CCCD người đại diện mới (mặt sau)",
        url: documentSvg("MẶT SAU CCCD", ["Ngày cấp: 15/05/2023", "Nơi cấp: Cục Cảnh sát QLHC về TTXH"], false),
      },
    );
  }

  if (row?.change_type === "LEGAL_INFO" || row?.change_type === "COMBINED") {
    docs.push({
      id: "reg-amendment",
      label: "Giấy phép đăng ký kinh doanh thay đổi (mới nhất)",
      url: documentSvg(
        "ĐĂNG KÝ DOANH NGHIỆP THAY ĐỔI",
        [
          `Tên: ${row.proposed_legal_name}`,
          `Mã số doanh nghiệp: ${row.tax_code}`,
          `Địa chỉ mới: ${row.proposed_contact_address}`,
          `Người đại diện: ${row.proposed_representative_name}`,
        ],
        true,
      ),
    });
  }

  if (row?.change_type === "PAYOUT_ACCOUNT" || row?.change_type === "COMBINED") {
    docs.push({
      id: "bank-confirmation",
      label: "Giấy xác nhận tài khoản ngân hàng chính thức",
      url: documentSvg(
        "XÁC NHẬN MỞ TÀI KHOẢN NGÂN HÀNG",
        [
          `Ngân hàng: ${row.proposed_bank_name}`,
          `Số tài khoản: ${row.proposed_bank_account_number}`,
          `Chủ tài khoản: ${row.proposed_bank_account_holder}`,
          "Tình trạng: Tài khoản thanh toán đang hoạt động",
        ],
        true,
      ),
    });
  }

  if (docs.length === 0) {
    docs.push({
      id: "doc-general",
      label: "Văn bản đề nghị thay đổi thông tin",
      url: documentSvg(
        "VĂN BẢN ĐỀ NGHỊ THAY ĐỔI",
        [`Đơn vị: ${row?.legal_name ?? ""}`, `Lý do: ${row?.reason ?? ""}`],
        false,
      ),
    });
  }

  return { data: docs, meta: {} };
}

const DECISION_LOG: Record<ApplicationDecision["kind"], string> = {
  claim: "Nhận xử lý yêu cầu thay đổi",
  release: "Trả yêu cầu thay đổi về hàng đợi",
  approve: "Duyệt thay đổi pháp lý / tài khoản nhận tiền",
  requestInfo: "Yêu cầu bổ sung thông tin thay đổi",
  reject: "Từ chối yêu cầu thay đổi",
};

/** Mock decision endpoint for legal change */
export function mockDecideLegalChange(recordId: string, decision: ApplicationDecision): ApiResponse<null> {
  assertMockSession();
  const row = LEGAL_CHANGES.find((r) => r.id === recordId);
  if (row) {
    if (decision.kind === "claim") {
      row.assignee = MOCK_CURRENT_ADMIN;
      row.status = "REVIEWING";
    } else if (decision.kind === "release") {
      row.assignee = null;
      row.status = "SUBMITTED";
    } else if (decision.kind === "approve") {
      row.status = "APPROVED";
      // Apply proposed values to current
      row.current_legal_name = row.proposed_legal_name;
      row.current_representative_name = row.proposed_representative_name;
      row.current_representative_id_number = row.proposed_representative_id_number;
      row.current_contact_address = row.proposed_contact_address;
      row.current_bank_name = row.proposed_bank_name;
      row.current_bank_account_number = row.proposed_bank_account_number;
      row.current_bank_account_holder = row.proposed_bank_account_holder;
      row.legal_name = row.proposed_legal_name;
    } else if (decision.kind === "requestInfo") {
      row.status = "NEEDS_INFO";
    } else if (decision.kind === "reject") {
      row.status = "REJECTED";
    }
  }

  const note =
    decision.kind === "requestInfo"
      ? `${decision.fields.join(", ")}. ${decision.note}`
      : decision.kind === "reject"
        ? `${decision.reasonLabel}. ${decision.note}`
        : null;

  appendMockAuditEntry(recordId, DECISION_LOG[decision.kind], note);
  return { data: null, meta: {} };
}
