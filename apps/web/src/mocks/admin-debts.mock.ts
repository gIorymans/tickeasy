import { matchesSearchTerm } from "@/lib/admin/search-match";
import type { ApiResponse } from "@/lib/api/types";
import type {
  DebtDetailDto,
  DebtListMeta,
  DebtPaymentRecordDto,
  DebtReasonType,
  DebtRowDto,
  DebtSortKey,
  DebtStatus,
} from "@/types/admin";
import { appendMockAuditEntry, auditLogOf, MOCK_CURRENT_ADMIN } from "./admin-review.mock";
import { withMockLatency } from "./mock-utils";
import { assertMockSession } from "./session.mock";

const NOW_MS = Date.now();
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

export interface DebtListQuery {
  status: DebtStatus;
  keyword?: string;
  reason?: string | null;
  reasonType?: DebtReasonType | null;
  organizer?: string | null;
  sort?: DebtSortKey;
  direction?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export const MOCK_DEBT_ORGANIZERS = [
  { id: "org-011", name: "Công ty CP Giải Trí Hà Nội" },
  { id: "org-007", name: "Công ty Sự Kiện Hương Việt" },
  { id: "org-004", name: "Liên đoàn Thể thao Trẻ" },
  { id: "org-002", name: "Sân Khấu Kịch Bình Minh" },
  { id: "org-005", name: "Ariyana Events Đà Nẵng" },
  { id: "org-003", name: "Tập Đoàn Sự Kiện Quốc Tế Sao Mai" },
  { id: "org-001", name: "Công ty TNHH Âm Nhạc Việt" },
  { id: "org-008", name: "Công ty Cổ Phần Âm Nhạc Sóng Xanh" },
  { id: "org-009", name: "CLB Điền Kinh Di Sản" },
];

export const MOCK_DEBT_REASONS = [
  { id: "EVENT_CANCELLATION", label: "Đền bù phí cổng do hủy sự kiện" },
  { id: "ADJUSTMENT", label: "Điều chỉnh đối soát" },
  { id: "OTHER", label: "Lý do khác" },
] as const;

export interface RecordDebtPaymentPayload {
  amount: number;
  reference_code: string;
  paid_at?: string;
  note?: string | null;
  document_url?: string | null;
  proof?: File;
}

const INITIAL_DEBTS: DebtDetailDto[] = [
  // 1. UNPAID - Sự kiện hủy (evt-017, stl-017)
  {
    id: "debt-001",
    debt_code: "DEBT-202610-0001",
    organizer_id: "org-011",
    organizer_name: "Công ty CP Giải Trí Hà Nội",
    event_id: "evt-017",
    event_name: "Chuyến Lưu Diễn Rock Mùa Thu (Đã Hủy)",
    settlement_id: "stl-017",
    settlement_number: "STL-202609-0017",
    reason_type: "EVENT_CANCELLATION",
    reason_detail: "Đền bù phí cổng thanh toán MoMo và chi phí xử lý hoàn tiền 100% cho 1.600 vé do sự kiện hủy đột xuất.",
    amount: 320000000,
    paid_amount: 0,
    remaining_amount: 320000000,
    status: "UNPAID",
    incurred_at: iso(NOW_MS - 20 * DAY_MS),
    created_at: iso(NOW_MS - 20 * DAY_MS),
    payments: [],
  },
  // 2. PARTIALLY_PAID - Điều chỉnh đối soát (evt-007, stl-007)
  {
    id: "debt-002",
    debt_code: "DEBT-202610-0002",
    organizer_id: "org-007",
    organizer_name: "Công ty Sự Kiện Hương Việt",
    event_id: "evt-007",
    event_name: "Lễ Hội Văn Hóa Ẩm Thực Ba Miền 2026",
    settlement_id: "stl-007",
    settlement_number: "STL-202610-0007",
    reason_type: "ADJUSTMENT",
    reason_detail: "Khấu trừ đối soát sai lệch doanh thu bán vé tại quầy POS kết nối cổng sàn và chi phí xử lý khiếu nại.",
    amount: 150000000,
    paid_amount: 50000000,
    remaining_amount: 100000000,
    status: "PARTIALLY_PAID",
    incurred_at: iso(NOW_MS - 12 * DAY_MS),
    created_at: iso(NOW_MS - 12 * DAY_MS),
    payments: [
      {
        id: "pay-002-1",
        debt_id: "debt-002",
        amount: 50000000,
        reference_code: "VCB261015091234",
        paid_at: iso(NOW_MS - 5 * DAY_MS),
        recorded_by: MOCK_CURRENT_ADMIN,
        note: "Thanh toán đợt 1 qua chuyển khoản VCB",
        created_at: iso(NOW_MS - 5 * DAY_MS),
      },
    ],
  },
  // 3. UNPAID - Điều chỉnh hoàn tiền chỗ ngồi (evt-004, stl-004)
  {
    id: "debt-003",
    debt_code: "DEBT-202610-0003",
    organizer_id: "org-004",
    organizer_name: "Liên đoàn Thể thao Trẻ",
    event_id: "evt-004",
    event_name: "Giải Bóng Đá Giao Hữu Mùa Thu 2026",
    settlement_id: "stl-004",
    settlement_number: "STL-202610-0004",
    reason_type: "ADJUSTMENT",
    reason_detail: "Điều chỉnh chi phí bồi hoàn tranh chấp vé khán đài B do thay đổi sơ đồ chỗ ngồi.",
    amount: 45000000,
    paid_amount: 0,
    remaining_amount: 45000000,
    status: "UNPAID",
    incurred_at: iso(NOW_MS - 8 * DAY_MS),
    created_at: iso(NOW_MS - 8 * DAY_MS),
    payments: [],
  },
  // 4. PARTIALLY_PAID - Vi phạm thông tin biểu diễn (evt-009, stl-009)
  {
    id: "debt-004",
    debt_code: "DEBT-202610-0004",
    organizer_id: "org-002",
    organizer_name: "Sân Khấu Kịch Bình Minh",
    event_id: "evt-009",
    event_name: "Vở Kịch: Lá Sầu Riêng Kinh Điển",
    settlement_id: "stl-009",
    settlement_number: "STL-202610-0009",
    reason_type: "OTHER",
    reason_detail: "Phạt vi phạm quy định thông tin biểu diễn không đúng với giấy phép được duyệt.",
    amount: 25000000,
    paid_amount: 10000000,
    remaining_amount: 15000000,
    status: "PARTIALLY_PAID",
    incurred_at: iso(NOW_MS - 15 * DAY_MS),
    created_at: iso(NOW_MS - 15 * DAY_MS),
    payments: [
      {
        id: "pay-004-1",
        debt_id: "debt-004",
        amount: 10000000,
        reference_code: "TCB261011883321",
        paid_at: iso(NOW_MS - 7 * DAY_MS),
        recorded_by: { account_id: "a41d7e93-5c2b-4f8a-9e16-3b7c0d5f2a84", name: "Trương Quốc Huy" },
        note: "Nộp phạt đợt 1 qua ngân hàng Techcombank",
        created_at: iso(NOW_MS - 7 * DAY_MS),
      },
    ],
  },
  // 5. PAID - Truy thu chi phí kỹ thuật (evt-005, stl-005)
  {
    id: "debt-005",
    debt_code: "DEBT-202609-0005",
    organizer_id: "org-005",
    organizer_name: "Ariyana Events Đà Nẵng",
    event_id: "evt-005",
    event_name: "Hòa Nhạc Giao Hưởng Mùa Đông",
    settlement_id: "stl-005",
    settlement_number: "STL-202610-0005",
    reason_type: "ADJUSTMENT",
    reason_detail: "Truy thu chi phí hỗ trợ kỹ thuật và kiểm soát vé phát sinh thêm ngoài gói dịch vụ.",
    amount: 35000000,
    paid_amount: 35000000,
    remaining_amount: 0,
    status: "PAID",
    incurred_at: iso(NOW_MS - 25 * DAY_MS),
    created_at: iso(NOW_MS - 25 * DAY_MS),
    payments: [
      {
        id: "pay-005-1",
        debt_id: "debt-005",
        amount: 35000000,
        reference_code: "BIDV2609289192",
        paid_at: iso(NOW_MS - 18 * DAY_MS),
        recorded_by: MOCK_CURRENT_ADMIN,
        note: "Đã tất toán toàn bộ qua chuyển khoản BIDV",
        created_at: iso(NOW_MS - 18 * DAY_MS),
      },
    ],
  },
  // 6. PAID - Hủy workshop (evt-015, stl-015)
  {
    id: "debt-006",
    debt_code: "DEBT-202609-0006",
    organizer_id: "org-003",
    organizer_name: "Tập Đoàn Sự Kiện Quốc Tế Sao Mai",
    event_id: "evt-015",
    event_name: "Hội Thảo Quốc Tế AI & Chuyển Đổi Số 2026",
    settlement_id: "stl-015",
    settlement_number: "STL-202609-0015",
    reason_type: "EVENT_CANCELLATION",
    reason_detail: "Phí cổng phát sinh do hủy phiên workshop chuyên đề ngày thứ 2.",
    amount: 80000000,
    paid_amount: 80000000,
    remaining_amount: 0,
    status: "PAID",
    incurred_at: iso(NOW_MS - 30 * DAY_MS),
    created_at: iso(NOW_MS - 30 * DAY_MS),
    payments: [
      {
        id: "pay-006-1",
        debt_id: "debt-006",
        amount: 40000000,
        reference_code: "MB260920112233",
        paid_at: iso(NOW_MS - 22 * DAY_MS),
        recorded_by: MOCK_CURRENT_ADMIN,
        note: "Thanh toán đợt 1",
        created_at: iso(NOW_MS - 22 * DAY_MS),
      },
      {
        id: "pay-006-2",
        debt_id: "debt-006",
        amount: 40000000,
        reference_code: "MB260925445566",
        paid_at: iso(NOW_MS - 16 * DAY_MS),
        recorded_by: MOCK_CURRENT_ADMIN,
        note: "Thanh toán đợt 2 - Tất toán công nợ",
        created_at: iso(NOW_MS - 16 * DAY_MS),
      },
    ],
  },
  // 7. CANCELLED - Nhầm lẫn dữ liệu đối soát được bãi bỏ (evt-001, stl-001)
  {
    id: "debt-007",
    debt_code: "DEBT-202609-0007",
    organizer_id: "org-001",
    organizer_name: "Công ty TNHH Âm Nhạc Việt",
    event_id: "evt-001",
    event_name: "Vietnam Music Festival 2026 - Mùa Lễ Hội Mới",
    settlement_id: "stl-001",
    settlement_number: "STL-202610-0001",
    reason_type: "OTHER",
    reason_detail: "Khoản công nợ ghi nhận nhầm trong quá trình đối soát dữ liệu hệ thống cũ, đã được kiểm toán bãi bỏ.",
    amount: 60000000,
    paid_amount: 0,
    remaining_amount: 0,
    status: "CANCELLED",
    incurred_at: iso(NOW_MS - 35 * DAY_MS),
    created_at: iso(NOW_MS - 35 * DAY_MS),
    cancellation_note: "Kiểm toán viên xác nhận dữ liệu trùng lặp từ kỳ trước. Hủy công nợ theo biên bản BB-202609-01.",
    cancelled_at: iso(NOW_MS - 28 * DAY_MS),
    cancelled_by: { account_id: "a41d7e93-5c2b-4f8a-9e16-3b7c0d5f2a84", name: "Trương Quốc Huy" },
    payments: [],
  },
  // 8. UNPAID - Hủy phân khu Fanzone PCCC (evt-010, stl-010)
  {
    id: "debt-008",
    debt_code: "DEBT-202610-0008",
    organizer_id: "org-008",
    organizer_name: "Công ty Cổ Phần Âm Nhạc Sóng Xanh",
    event_id: "evt-010",
    event_name: "Đại Nhạc Hội EDM SoundWave 2026",
    settlement_id: "stl-010",
    settlement_number: "STL-202610-0010",
    reason_type: "EVENT_CANCELLATION",
    reason_detail: "Phí cổng thanh toán bù đắp do hủy khu vực Fanzone vì lý do an toàn PCCC.",
    amount: 185000000,
    paid_amount: 0,
    remaining_amount: 185000000,
    status: "UNPAID",
    incurred_at: iso(NOW_MS - 4 * DAY_MS),
    created_at: iso(NOW_MS - 4 * DAY_MS),
    payments: [],
  },
  // 9. PARTIALLY_PAID - Bão hoãn cự ly (evt-011, stl-011)
  {
    id: "debt-009",
    debt_code: "DEBT-202610-0009",
    organizer_id: "org-009",
    organizer_name: "CLB Điền Kinh Di Sản",
    event_id: "evt-011",
    event_name: "Giải Chạy Bán Marathon Hạ Long Heritage 2026",
    settlement_id: "stl-011",
    settlement_number: "STL-202610-0011",
    reason_type: "ADJUSTMENT",
    reason_detail: "Bồi hoàn chi phí vận chuyển bib và hoàn tiền cự ly 42km do thời tiết bão.",
    amount: 95000000,
    paid_amount: 45000000,
    remaining_amount: 50000000,
    status: "PARTIALLY_PAID",
    incurred_at: iso(NOW_MS - 9 * DAY_MS),
    created_at: iso(NOW_MS - 9 * DAY_MS),
    payments: [
      {
        id: "pay-009-1",
        debt_id: "debt-009",
        amount: 45000000,
        reference_code: "VIETIN2610147788",
        paid_at: iso(NOW_MS - 2 * DAY_MS),
        recorded_by: MOCK_CURRENT_ADMIN,
        note: "Đã nộp phần bồi hoàn cự ly 42km đợt 1",
        created_at: iso(NOW_MS - 2 * DAY_MS),
      },
    ],
  },
  // 10. CANCELLED - Chuyển giao bảo hiểm chi trả (evt-018, stl-018)
  {
    id: "debt-010",
    debt_code: "DEBT-202608-0010",
    organizer_id: "org-007",
    organizer_name: "Công ty Sự Kiện Hương Việt",
    event_id: "evt-018",
    event_name: "Lễ Hội Ẩm Thực Đường Phố Hè 2026",
    settlement_id: "stl-018",
    settlement_number: "STL-202608-0018",
    reason_type: "EVENT_CANCELLATION",
    reason_detail: "Khoản đền bù được đối trừ sang hợp đồng bảo hiểm sự kiện theo thỏa thuận 3 bên.",
    amount: 110000000,
    paid_amount: 0,
    remaining_amount: 0,
    status: "CANCELLED",
    incurred_at: iso(NOW_MS - 50 * DAY_MS),
    created_at: iso(NOW_MS - 50 * DAY_MS),
    cancellation_note: "Công ty bảo hiểm Bảo Việt đã thanh toán trực tiếp nghĩa vụ này thay cho BTC theo hợp đồng số BV-2026-081.",
    cancelled_at: iso(NOW_MS - 40 * DAY_MS),
    cancelled_by: MOCK_CURRENT_ADMIN,
    payments: [],
  },
];

const debtsDb: DebtDetailDto[] = [...INITIAL_DEBTS];

// Seed initial audit log entries for all debts
debtsDb.forEach((debt) => {
  const log = auditLogOf(debt.id);
  if (log.length === 0) {
    if (debt.cancelled_at && debt.cancelled_by) {
      log.push({
        id: `${debt.id}-cancelled`,
        occurred_at: debt.cancelled_at,
        actor: debt.cancelled_by,
        action: "Hủy công nợ",
        note: debt.cancellation_note || null,
      });
    }
    debt.payments.forEach((payment) => {
      log.push({
        id: payment.id,
        occurred_at: payment.paid_at,
        actor: payment.recorded_by,
        action: `Ghi nhận trả nợ: ${new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(payment.amount)} (Mã tham chiếu: ${payment.reference_code})`,
        note: payment.note || null,
      });
    });
    log.push({
      id: `${debt.id}-init`,
      occurred_at: debt.created_at,
      actor: null,
      action: `Hệ thống ghi nhận công nợ mới: ${new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(debt.amount)}`,
      note: debt.reason_detail || null,
    });
    // Newest first, matching entries appended later by appendMockAuditEntry.
    log.sort((a, b) => new Date(b.occurred_at).getTime() - new Date(a.occurred_at).getTime());
  }
});

/** Debts of one organization as list rows, for the organization detail page (TASK 13). */
export function mockDebtsOfOrganization(organizationId: string): DebtRowDto[] {
  // A detail record is a valid list row; copy it so callers cannot mutate the store.
  return debtsDb.filter((debt) => debt.organizer_id === organizationId).map((debt): DebtRowDto => ({ ...debt }));
}

const COMPARATORS: Record<DebtSortKey, (a: DebtRowDto, b: DebtRowDto) => number> = {
  createdAt: (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  incurredAt: (a, b) => new Date(a.incurred_at).getTime() - new Date(b.incurred_at).getTime(),
  amount: (a, b) => a.amount - b.amount,
  paidAmount: (a, b) => a.paid_amount - b.paid_amount,
  remainingAmount: (a, b) => a.remaining_amount - b.remaining_amount,
  organizerName: (a, b) => a.organizer_name.localeCompare(b.organizer_name, "vi"),
  eventName: (a, b) => a.event_name.localeCompare(b.event_name, "vi"),
};

export interface DebtListPayload {
  items: DebtRowDto[];
  meta: DebtListMeta;
  filter_options: { organizers: { id: string; name: string }[] };
}

/**
 * List debts matching tab, keyword, reason type, sorting, and pagination (TASK 12).
 * Returns total_uncollected_amount calculated over matching items under current filters.
 */
export async function mockListDebts(
  query: DebtListQuery,
  signal?: AbortSignal,
): Promise<ApiResponse<DebtListPayload>> {
  assertMockSession();

  const kw = query.keyword?.trim() ?? "";
  const reason = query.reason || query.reasonType || null;
  const organizer = query.organizer || null;

  // 1. Filter by keyword, reason and organizer
  const matchingFilters = debtsDb.filter((row) => {
    if (reason && reason !== "ALL") {
      const reasonType = reason === "EVENT_CANCELLATION_GATEWAY_FEE" ? "EVENT_CANCELLATION" : reason;
      if (row.reason_type !== reasonType) return false;
    }
    if (organizer && organizer !== "ALL") {
      if (row.organizer_id !== organizer && row.organizer_name !== organizer) {
        return false;
      }
    }
    if (kw) {
      const matchCode = matchesSearchTerm(row.debt_code, kw);
      const matchOrg = matchesSearchTerm(row.organizer_name, kw);
      const matchEvent = matchesSearchTerm(row.event_name, kw);
      const matchReason = row.reason_detail ? matchesSearchTerm(row.reason_detail, kw) : false;
      const matchSettlement = row.settlement_number ? matchesSearchTerm(row.settlement_number, kw) : false;
      if (!matchCode && !matchOrg && !matchEvent && !matchReason && !matchSettlement) {
        return false;
      }
    }
    return true;
  });

  // 2. Count by status across matching filters
  const counts_by_status: Record<DebtStatus, number> = {
    UNPAID: 0,
    PARTIALLY_PAID: 0,
    PAID: 0,
    CANCELLED: 0,
  };
  matchingFilters.forEach((row) => {
    counts_by_status[row.status] += 1;
  });

  // 3. Total uncollected amount under current keyword/reason filter
  // Sum remaining_amount of UNPAID and PARTIALLY_PAID
  const total_uncollected_amount = matchingFilters
    .filter((r) => r.status === "UNPAID" || r.status === "PARTIALLY_PAID")
    .reduce((sum, r) => sum + r.remaining_amount, 0);

  // 4. Filter by status tab
  const statusRows = matchingFilters.filter((row) => row.status === query.status);

  // 5. Sort
  const sortKey: DebtSortKey = query.sort ?? "incurredAt";
  const direction = query.direction ?? "desc";
  const factor = direction === "asc" ? 1 : -1;
  const comparator = COMPARATORS[sortKey] ?? COMPARATORS.incurredAt;

  const sorted = [...statusRows].sort((a, b) => comparator(a, b) * factor);

  // 6. Paginate
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.max(1, query.pageSize ?? 25);
  const startIndex = (page - 1) * pageSize;
  const paginated = sorted.slice(startIndex, startIndex + pageSize);

  const responseData: DebtRowDto[] = paginated.map((d) => {
    // Strip heavy fields for list rows
    const { payments: _p, cancellation_note: _cn, cancelled_at: _ca, cancelled_by: _cb, ...rest } = d;
    return {
      ...rest,
      original_amount: rest.original_amount ?? rest.amount,
    };
  });

  const payload: DebtListPayload = {
    items: responseData,
    filter_options: { organizers: MOCK_DEBT_ORGANIZERS },
    meta: {
      total: statusRows.length,
      page,
      page_size: pageSize,
      has_next: startIndex + pageSize < statusRows.length,
      counts_by_status,
      total_uncollected_amount,
    },
  };

  return withMockLatency(
    () => ({
      data: payload,
      meta: {},
    }),
    signal,
    200,
  );
}

/**
 * Get full debt detail including payment records (TASK 12).
 */
export async function mockGetDebtDetail(
  id: string,
  signal?: AbortSignal,
): Promise<ApiResponse<DebtDetailDto>> {
  assertMockSession();

  const found = debtsDb.find((d) => d.id === id);
  if (!found) {
    throw new Error(`Không tìm thấy hồ sơ công nợ với mã: ${id}`);
  }

  const detail: DebtDetailDto = {
    ...found,
    original_amount: found.original_amount ?? found.amount,
    payments: found.payments.map((p, idx) => ({
      ...p,
      installment_no: p.installment_no ?? (found.payments.length - idx),
      transferred_at: p.transferred_at ?? p.paid_at,
    })),
  };

  return withMockLatency(
    () => ({
      data: detail,
      meta: {},
    }),
    signal,
    150,
  );
}

/**
 * Record a payment made by the organizer against a debt (TASK 12).
 * Updates paid_amount, remaining_amount, debt status, and appends to audit log.
 */
export async function mockRecordDebtPayment(
  debtId: string,
  payload: RecordDebtPaymentPayload,
): Promise<ApiResponse<DebtDetailDto>> {
  assertMockSession();

  const debtIndex = debtsDb.findIndex((d) => d.id === debtId);
  if (debtIndex === -1) {
    throw new Error(`Không tìm thấy khoản công nợ: ${debtId}`);
  }

  const currentDebt = debtsDb[debtIndex];

  if (currentDebt.status === "PAID") {
    throw new Error("Khoản công nợ này đã được thanh toán đủ, không thể ghi nhận thêm.");
  }
  if (currentDebt.status === "CANCELLED") {
    throw new Error("Khoản công nợ này đã bị hủy bỏ.");
  }

  const paymentAmount = Number(payload.amount);
  if (isNaN(paymentAmount) || paymentAmount <= 0) {
    throw new Error("Số tiền thanh toán phải lớn hơn 0.");
  }
  if (paymentAmount > currentDebt.remaining_amount) {
    throw new Error(
      `Số tiền thanh toán (${new Intl.NumberFormat("vi-VN").format(paymentAmount)} đ) không được vượt quá số nợ còn lại (${new Intl.NumberFormat("vi-VN").format(currentDebt.remaining_amount)} đ).`,
    );
  }

  const refCode = payload.reference_code?.trim();
  if (!refCode) {
    throw new Error("Vui lòng nhập mã tham chiếu giao dịch chuyển khoản.");
  }

  const paidAt = payload.paid_at || new Date().toISOString();
  const paidAtMs = new Date(paidAt).getTime();
  if (Number.isNaN(paidAtMs) || paidAtMs > Date.now()) {
    throw new Error("Thời điểm thanh toán không hợp lệ hoặc ở tương lai.");
  }

  const newPayment: DebtPaymentRecordDto = {
    id: `pay-${debtId}-${Date.now()}`,
    debt_id: debtId,
    installment_no: currentDebt.payments.length + 1,
    amount: paymentAmount,
    reference_code: refCode,
    paid_at: paidAt,
    transferred_at: paidAt,
    recorded_by: MOCK_CURRENT_ADMIN,
    note: payload.note?.trim() || null,
    document_url: payload.document_url?.trim() || null,
    created_at: new Date().toISOString(),
  };

  const updatedPaidAmount = currentDebt.paid_amount + paymentAmount;
  const updatedRemainingAmount = Math.max(0, currentDebt.amount - updatedPaidAmount);
  const updatedStatus: DebtStatus = updatedRemainingAmount === 0 ? "PAID" : "PARTIALLY_PAID";

  const updatedDebt: DebtDetailDto = {
    ...currentDebt,
    original_amount: currentDebt.original_amount ?? currentDebt.amount,
    paid_amount: updatedPaidAmount,
    remaining_amount: updatedRemainingAmount,
    status: updatedStatus,
    payments: [newPayment, ...currentDebt.payments],
  };

  debtsDb[debtIndex] = updatedDebt;

  // Append entry to audit log
  const formattedAmount = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    paymentAmount,
  );
  appendMockAuditEntry(
    debtId,
    `Ghi nhận thanh toán trả nợ: ${formattedAmount} (Mã tham chiếu: ${refCode})`,
    payload.note?.trim() || null,
  );

  return withMockLatency(
    () => ({
      data: updatedDebt,
      meta: {},
    }),
    undefined,
    200,
  );
}
