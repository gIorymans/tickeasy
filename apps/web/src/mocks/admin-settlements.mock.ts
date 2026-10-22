import { matchesSearchTerm } from "@/lib/admin/search-match";
import type { ApiResponse } from "@/lib/api/types";
import type {
  SettlementListMeta,
  SettlementRowDto,
  SettlementSortKey,
  SettlementStatus,
} from "@/types/admin";
import { withMockLatency } from "./mock-utils";

const NOW_MS = Date.now();
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

export interface SettlementListQuery {
  status: SettlementStatus;
  keyword?: string;
  organizer?: string | null;
  event?: string | null;
  dMilestone?: string | null;
  nearPayoutDue?: boolean;
  sort: SettlementSortKey;
  direction: "asc" | "desc";
  page: number;
  pageSize: number;
}

const INITIAL_SETTLEMENTS: SettlementRowDto[] = [
  // 1-5: CALCULATED (Đã tính, chờ duyệt chốt số liệu)
  {
    id: "stl-001",
    settlement_number: "STL-202610-0001",
    event_id: "evt-001",
    event_name: "Vietnam Music Festival 2026 - Mùa Lễ Hội Mới",
    organizer_id: "org-001",
    organizer_name: "Công ty TNHH Âm Nhạc Việt",
    d_milestone: 3,
    d_milestone_label: "D+3",
    payout_due_at: iso(NOW_MS + 12 * DAY_MS), // Còn 12 ngày
    gross_revenue: 14500000000,
    net_revenue: 13775000000,
    debt_amount: 0,
    status: "CALCULATED",
    hold_reason: null,
    paid_amount: 0,
    payout_amount: 13775000000,
    has_pending_bank_change: false,
    bank_account_info: {
      bank_name: "Vietcombank",
      account_number: "0071001234567",
      account_holder: "CONG TY TNHH AM NHAC VIET",
    },
    created_at: iso(NOW_MS - 3 * DAY_MS),
  },
  {
    id: "stl-002",
    settlement_number: "STL-202610-0002",
    event_id: "evt-002",
    event_name: "Đêm Nhạc Trịnh Công Sơn - Biển Nhớ & Mùa Thu",
    organizer_id: "org-002",
    organizer_name: "Sân Khấu Kịch Bình Minh",
    d_milestone: 5,
    d_milestone_label: "D+5",
    payout_due_at: iso(NOW_MS + 10 * DAY_MS),
    gross_revenue: 2800000000,
    net_revenue: 2660000000,
    debt_amount: 0,
    status: "CALCULATED",
    hold_reason: null,
    paid_amount: 0,
    payout_amount: 2660000000,
    has_pending_bank_change: true,
    bank_account_info: {
      bank_name: "Techcombank",
      account_number: "19034567890123",
      account_holder: "SAN KHAU KICH BINH MINH",
    },
    created_at: iso(NOW_MS - 5 * DAY_MS),
  },
  {
    id: "stl-003",
    settlement_number: "STL-202610-0003",
    event_id: "evt-003",
    event_name: "Triển Lãm Công Nghệ & Khởi Nghiệp TechExpo 2026",
    organizer_id: "org-003",
    organizer_name: "Tập Đoàn Sự Kiện Quốc Tế Sao Mai",
    d_milestone: 10,
    d_milestone_label: "D+10",
    payout_due_at: iso(NOW_MS + 5 * DAY_MS),
    gross_revenue: 8500000000,
    net_revenue: 8075000000,
    debt_amount: 0,
    status: "CALCULATED",
    hold_reason: null,
    paid_amount: 0,
    payout_amount: 8075000000,
    has_pending_bank_change: false,
    bank_account_info: {
      bank_name: "MB Bank",
      account_number: "0888999888",
      account_holder: "TAP DOAN SU KIEN QUOC TE SAO MAI",
    },
    created_at: iso(NOW_MS - 10 * DAY_MS),
  },
  {
    id: "stl-004",
    settlement_number: "STL-202610-0004",
    event_id: "evt-004",
    event_name: "Giải Bóng Đá Giao Hữu Mùa Thu 2026",
    organizer_id: "org-004",
    organizer_name: "Liên đoàn Thể thao Trẻ",
    d_milestone: 14,
    d_milestone_label: "D+14",
    payout_due_at: iso(NOW_MS + 1 * DAY_MS), // Sắp đến hạn giải ngân (Còn 1 ngày)
    gross_revenue: 4200000000,
    net_revenue: 3990000000,
    debt_amount: 0,
    status: "CALCULATED",
    hold_reason: null,
    paid_amount: 0,
    payout_amount: 3990000000,
    has_pending_bank_change: false,
    bank_account_info: {
      bank_name: "ACB",
      account_number: "2468101214",
      account_holder: "LIEN DOAN THE THAO TRE",
    },
    created_at: iso(NOW_MS - 14 * DAY_MS),
  },
  {
    id: "stl-005",
    settlement_number: "STL-202610-0005",
    event_id: "evt-005",
    event_name: "Hòa Nhạc Giao Hưởng Mùa Đông",
    organizer_id: "org-005",
    organizer_name: "Ariyana Events Đà Nẵng",
    d_milestone: 16,
    d_milestone_label: "D+16",
    payout_due_at: iso(NOW_MS - 1 * DAY_MS), // Quá hạn 1 ngày!
    gross_revenue: 1200000000,
    net_revenue: 1140000000,
    debt_amount: 0,
    status: "CALCULATED",
    hold_reason: null,
    paid_amount: 0,
    payout_amount: 1140000000,
    has_pending_bank_change: false,
    bank_account_info: {
      bank_name: "BIDV",
      account_number: "1234567890",
      account_holder: "ARIYANA EVENTS DA NANG",
    },
    created_at: iso(NOW_MS - 16 * DAY_MS),
  },

  // 6-9: ON_HOLD (Tạm giữ giải ngân)
  {
    id: "stl-006",
    settlement_number: "STL-202610-0006",
    event_id: "evt-006",
    event_name: "Indie Pop Night: Acoustic Chill Saigon",
    organizer_id: "org-006",
    organizer_name: "Saigon Indie Collective",
    d_milestone: 7,
    d_milestone_label: "D+7",
    payout_due_at: iso(NOW_MS + 8 * DAY_MS),
    gross_revenue: 650000000,
    net_revenue: 590000000,
    debt_amount: 0,
    status: "ON_HOLD",
    hold_reason: "Đang xử lý yêu cầu thay đổi tài khoản ngân hàng nhận tiền của Ban tổ chức.",
    paid_amount: 0,
    payout_amount: 590000000,
    has_pending_bank_change: true,
    bank_account_info: {
      bank_name: "VietinBank",
      account_number: "102003004005",
      account_holder: "SAIGON INDIE COLLECTIVE",
    },
    created_at: iso(NOW_MS - 7 * DAY_MS),
  },
  {
    id: "stl-007",
    settlement_number: "STL-202610-0007",
    event_id: "evt-007",
    event_name: "Hội Chợ Ẩm Thực Ba Miền & Beer Fest 2026",
    organizer_id: "org-007",
    organizer_name: "Công ty Sự Kiện Hương Việt",
    d_milestone: 12,
    d_milestone_label: "D+12",
    payout_due_at: iso(NOW_MS + 3 * DAY_MS), // Sắp đến hạn (Còn 3 ngày)
    gross_revenue: 3500000000,
    net_revenue: 3150000000,
    debt_amount: 150000000, // Có công nợ
    status: "ON_HOLD",
    hold_reason: "Có 28 yêu cầu hoàn tiền do sự cố dời thời gian biểu diễn đang chờ xác minh.",
    paid_amount: 0,
    payout_amount: 3000000000,
    has_pending_bank_change: false,
    bank_account_info: {
      bank_name: "VPBank",
      account_number: "9876543210",
      account_holder: "CONG TY SU KIEN HUONG VIET",
    },
    created_at: iso(NOW_MS - 12 * DAY_MS),
  },
  {
    id: "stl-008",
    settlement_number: "STL-202610-0008",
    event_id: "evt-008",
    event_name: "Ha Noi Rock City Vol.12 - Mở Rộng Vé",
    organizer_id: "org-011",
    organizer_name: "Công ty CP Giải Trí Hà Nội",
    d_milestone: 15,
    d_milestone_label: "D+15",
    payout_due_at: iso(NOW_MS + 4 * HOUR_MS), // Sắp đến hạn (Còn 4 giờ)
    gross_revenue: 1980000000,
    net_revenue: 1820000000,
    debt_amount: 0,
    status: "ON_HOLD",
    hold_reason: "Tạm giữ do tranh chấp bản quyền tác phẩm biểu diễn đang chờ phán quyết.",
    paid_amount: 0,
    payout_amount: 1820000000,
    has_pending_bank_change: false,
    bank_account_info: {
      bank_name: "Techcombank",
      account_number: "190222333444",
      account_holder: "CONG TY CP GIAI TRI HA NOI",
    },
    created_at: iso(NOW_MS - 15 * DAY_MS),
  },
  {
    id: "stl-009",
    settlement_number: "STL-202610-0009",
    event_id: "evt-009",
    event_name: "Vở Kịch: Lá Sầu Riêng Kinh Điển",
    organizer_id: "org-002",
    organizer_name: "Sân Khấu Kịch Bình Minh",
    d_milestone: 18,
    d_milestone_label: "D+18",
    payout_due_at: iso(NOW_MS - 3 * DAY_MS), // Quá hạn 3 ngày
    gross_revenue: 750000000,
    net_revenue: 700000000,
    debt_amount: 0,
    status: "ON_HOLD",
    hold_reason: "Hồ sơ pháp lý tổ chức có thay đổi người đại diện chưa được duyệt.",
    paid_amount: 0,
    payout_amount: 700000000,
    has_pending_bank_change: true,
    bank_account_info: {
      bank_name: "Vietcombank",
      account_number: "0011004455667",
      account_holder: "SAN KHAU KICH BINH MINH",
    },
    created_at: iso(NOW_MS - 18 * DAY_MS),
  },

  // 10-14: APPROVED (Đã duyệt chốt, chờ giải ngân)
  {
    id: "stl-010",
    settlement_number: "STL-202610-0010",
    event_id: "evt-010",
    event_name: "Đại Nhạc Hội EDM SoundWave 2026",
    organizer_id: "org-008",
    organizer_name: "Công ty Cổ Phần Âm Nhạc Sóng Xanh",
    d_milestone: 6,
    d_milestone_label: "D+6",
    payout_due_at: iso(NOW_MS + 9 * DAY_MS),
    gross_revenue: 25000000000,
    net_revenue: 23750000000,
    debt_amount: 0,
    status: "APPROVED",
    hold_reason: null,
    paid_amount: 0,
    payout_amount: 23750000000,
    has_pending_bank_change: false,
    bank_account_info: {
      bank_name: "Vietcombank",
      account_number: "0071009988776",
      account_holder: "CONG TY CP AM NHAC SONG XANH",
    },
    created_at: iso(NOW_MS - 6 * DAY_MS),
  },
  {
    id: "stl-011",
    settlement_number: "STL-202610-0011",
    event_id: "evt-011",
    event_name: "Giải Chạy Bán Marathon Hạ Long Heritage 2026",
    organizer_id: "org-009",
    organizer_name: "CLB Điền Kinh Di Sản",
    d_milestone: 13,
    d_milestone_label: "D+13",
    payout_due_at: iso(NOW_MS + 2 * DAY_MS), // Sắp đến hạn
    gross_revenue: 5600000000,
    net_revenue: 5320000000,
    debt_amount: 0,
    status: "APPROVED",
    hold_reason: null,
    paid_amount: 0,
    payout_amount: 5320000000,
    has_pending_bank_change: false,
    bank_account_info: {
      bank_name: "TPBank",
      account_number: "03456789123",
      account_holder: "CLB DIEN KINH DI SAN",
    },
    created_at: iso(NOW_MS - 13 * DAY_MS),
  },
  {
    id: "stl-012",
    settlement_number: "STL-202610-0012",
    event_id: "evt-012",
    event_name: "Liên Hoan Phim Hoạt Hình Châu Á 2026",
    organizer_id: "org-010",
    organizer_name: "Hội Điện Ảnh Trẻ Việt Nam",
    d_milestone: 14,
    d_milestone_label: "D+14",
    payout_due_at: iso(NOW_MS + 18 * HOUR_MS), // Sắp đến hạn (Còn 18 giờ)
    gross_revenue: 3200000000,
    net_revenue: 3040000000,
    debt_amount: 0,
    status: "APPROVED",
    hold_reason: null,
    paid_amount: 0,
    payout_amount: 3040000000,
    has_pending_bank_change: false,
    bank_account_info: {
      bank_name: "Sacombank",
      account_number: "060123456789",
      account_holder: "HOI DIEN ANH TRE VIET NAM",
    },
    created_at: iso(NOW_MS - 14 * DAY_MS),
  },

  // 15-18: PARTIALLY_PAID (Đã chi một phần)
  {
    id: "stl-013",
    settlement_number: "STL-202610-0013",
    event_id: "evt-013",
    event_name: "Live Concert: Những Bản Tình Ca Tháng 10",
    organizer_id: "org-001",
    organizer_name: "Công ty TNHH Âm Nhạc Việt",
    d_milestone: 8,
    d_milestone_label: "D+8",
    payout_due_at: iso(NOW_MS + 7 * DAY_MS),
    gross_revenue: 12000000000,
    net_revenue: 11400000000,
    debt_amount: 0,
    status: "PARTIALLY_PAID",
    hold_reason: null,
    paid_amount: 6000000000,
    payout_amount: 11400000000,
    has_pending_bank_change: false,
    bank_account_info: {
      bank_name: "Vietcombank",
      account_number: "0071001234567",
      account_holder: "CONG TY TNHH AM NHAC VIET",
    },
    created_at: iso(NOW_MS - 8 * DAY_MS),
  },
  {
    id: "stl-014",
    settlement_number: "STL-202610-0014",
    event_id: "evt-014",
    event_name: "Lễ Hội Ánh Sáng LightFest Đà Nẵng",
    organizer_id: "org-005",
    organizer_name: "Ariyana Events Đà Nẵng",
    d_milestone: 14,
    d_milestone_label: "D+14",
    payout_due_at: iso(NOW_MS + 1 * DAY_MS), // Sắp đến hạn
    gross_revenue: 8000000000,
    net_revenue: 7600000000,
    debt_amount: 0,
    status: "PARTIALLY_PAID",
    hold_reason: null,
    paid_amount: 4000000000,
    payout_amount: 7600000000,
    has_pending_bank_change: false,
    bank_account_info: {
      bank_name: "BIDV",
      account_number: "1234567890",
      account_holder: "ARIYANA EVENTS DA NANG",
    },
    created_at: iso(NOW_MS - 14 * DAY_MS),
  },

  // 19-23: PAID (Đã chi hoàn tất)
  {
    id: "stl-015",
    settlement_number: "STL-202609-0015",
    event_id: "evt-015",
    event_name: "Hội Thảo Quốc Tế AI & Chuyển Đổi Số 2026",
    organizer_id: "org-003",
    organizer_name: "Tập Đoàn Sự Kiện Quốc Tế Sao Mai",
    d_milestone: 15,
    d_milestone_label: "D+15",
    payout_due_at: iso(NOW_MS - 10 * DAY_MS),
    gross_revenue: 4500000000,
    net_revenue: 4275000000,
    debt_amount: 0,
    status: "PAID",
    hold_reason: null,
    paid_amount: 4275000000,
    payout_amount: 4275000000,
    has_pending_bank_change: false,
    bank_account_info: {
      bank_name: "MB Bank",
      account_number: "0888999888",
      account_holder: "TAP DOAN SU KIEN QUOC TE SAO MAI",
    },
    created_at: iso(NOW_MS - 25 * DAY_MS),
  },
  {
    id: "stl-016",
    settlement_number: "STL-202609-0016",
    event_id: "evt-016",
    event_name: "Đêm Thơ Nhạc Kỷ Niệm 50 Năm",
    organizer_id: "org-002",
    organizer_name: "Sân Khấu Kịch Bình Minh",
    d_milestone: 15,
    d_milestone_label: "D+15",
    payout_due_at: iso(NOW_MS - 15 * DAY_MS),
    gross_revenue: 1800000000,
    net_revenue: 1710000000,
    debt_amount: 0,
    status: "PAID",
    hold_reason: null,
    paid_amount: 1710000000,
    payout_amount: 1710000000,
    has_pending_bank_change: false,
    bank_account_info: {
      bank_name: "Techcombank",
      account_number: "19034567890123",
      account_holder: "SAN KHAU KICH BINH MINH",
    },
    created_at: iso(NOW_MS - 30 * DAY_MS),
  },

  // 24-26: CANCELLED (Đã hủy / Công nợ hoàn toàn)
  {
    id: "stl-017",
    settlement_number: "STL-202609-0017",
    event_id: "evt-017",
    event_name: "Chuyến Lưu Diễn Rock Mùa Thu (Đã Hủy)",
    organizer_id: "org-011",
    organizer_name: "Công ty CP Giải Trí Hà Nội",
    d_milestone: 3,
    d_milestone_label: "D+3",
    payout_due_at: iso(NOW_MS - 20 * DAY_MS),
    gross_revenue: 0,
    net_revenue: 0,
    debt_amount: 320000000, // Phát sinh công nợ do phí cổng thanh toán & hoàn tiền
    status: "CANCELLED",
    hold_reason: "Sự kiện hủy hoàn toàn. Đã chuyển nghĩa vụ tài chính sang sổ công nợ.",
    paid_amount: 0,
    payout_amount: 0,
    has_pending_bank_change: false,
    bank_account_info: {
      bank_name: "Techcombank",
      account_number: "190222333444",
      account_holder: "CONG TY CP GIAI TRI HA NOI",
    },
    created_at: iso(NOW_MS - 23 * DAY_MS),
  },
  {
    id: "stl-018",
    settlement_number: "STL-202608-0018",
    event_id: "evt-018",
    event_name: "Lễ Hội Ẩm Thực Đường Phố Hè 2026",
    organizer_id: "org-007",
    organizer_name: "Công ty Sự Kiện Hương Việt",
    d_milestone: 3,
    d_milestone_label: "D+3",
    payout_due_at: iso(NOW_MS - 45 * DAY_MS),
    gross_revenue: 0,
    net_revenue: 0,
    debt_amount: 85000000,
    status: "CANCELLED",
    hold_reason: "Hủy do thời tiết bất khả kháng.",
    paid_amount: 0,
    payout_amount: 0,
    has_pending_bank_change: false,
    bank_account_info: {
      bank_name: "VPBank",
      account_number: "9876543210",
      account_holder: "CONG TY SU KIEN HUONG VIET",
    },
    created_at: iso(NOW_MS - 48 * DAY_MS),
  },
];

let settlementsStore = [...INITIAL_SETTLEMENTS];

export function resetMockSettlements() {
  settlementsStore = [...INITIAL_SETTLEMENTS];
}

export const MOCK_SETTLEMENT_ORGANIZERS = Array.from(
  new Map(INITIAL_SETTLEMENTS.map((s) => [s.organizer_id, { id: s.organizer_id, name: s.organizer_name }])).values()
);

export const MOCK_SETTLEMENT_EVENTS = Array.from(
  new Map(INITIAL_SETTLEMENTS.map((s) => [s.event_id, { id: s.event_id, name: s.event_name }])).values()
);

export async function mockListSettlements(
  query: SettlementListQuery,
  signal?: AbortSignal
): Promise<ApiResponse<{ items: SettlementRowDto[]; meta: SettlementListMeta }>> {
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  // Filter
  const filtered = settlementsStore.filter((item) => {
    // 1. Tab status match
    if (item.status !== query.status) return false;

    // 2. Keyword search
    if (query.keyword && query.keyword.trim().length > 0) {
      const term = query.keyword.trim();
      const match =
        matchesSearchTerm(item.event_name, term) ||
        matchesSearchTerm(item.settlement_number, term) ||
        matchesSearchTerm(item.organizer_name, term);
      if (!match) return false;
    }

    // 3. Organizer filter
    if (query.organizer && item.organizer_id !== query.organizer && item.organizer_name !== query.organizer) {
      return false;
    }

    // 4. Event filter
    if (query.event && item.event_id !== query.event && item.event_name !== query.event) {
      return false;
    }

    // 5. D Milestone filter
    if (query.dMilestone) {
      if (query.dMilestone === "D3" && item.d_milestone > 3) return false;
      if (query.dMilestone === "D7" && (item.d_milestone <= 3 || item.d_milestone > 7)) return false;
      if (query.dMilestone === "D15" && item.d_milestone <= 7) return false;
    }

    // 6. Near payout due filter (remaining <= 3 days or overdue)
    if (query.nearPayoutDue) {
      const dueMs = new Date(item.payout_due_at).getTime();
      const diffMs = dueMs - NOW_MS;
      const isNearOrOverdue = diffMs <= 3 * DAY_MS;
      if (!isNearOrOverdue) return false;
    }

    return true;
  });

  // Sort
  filtered.sort((a, b) => {
    let comparison = 0;
    switch (query.sort) {
      case "payoutDueAt":
        comparison = new Date(a.payout_due_at).getTime() - new Date(b.payout_due_at).getTime();
        break;
      case "dMilestone":
        comparison = a.d_milestone - b.d_milestone;
        break;
      case "netRevenue":
        comparison = a.net_revenue - b.net_revenue;
        break;
      case "debtAmount":
        comparison = a.debt_amount - b.debt_amount;
        break;
      case "eventName":
        comparison = a.event_name.localeCompare(b.event_name, "vi");
        break;
      case "organizerName":
        comparison = a.organizer_name.localeCompare(b.organizer_name, "vi");
        break;
      default:
        comparison = 0;
    }
    return query.direction === "desc" ? -comparison : comparison;
  });

  // Tab counts
  const counts_by_status: Record<SettlementStatus, number> = {
    CALCULATED: 0,
    ON_HOLD: 0,
    APPROVED: 0,
    PARTIALLY_PAID: 0,
    PAID: 0,
    CANCELLED: 0,
  };
  let near_payout_due_count = 0;

  for (const item of settlementsStore) {
    counts_by_status[item.status]++;
    const diffMs = new Date(item.payout_due_at).getTime() - NOW_MS;
    if (diffMs <= 3 * DAY_MS && (item.status === "CALCULATED" || item.status === "ON_HOLD" || item.status === "APPROVED")) {
      near_payout_due_count++;
    }
  }

  // Pagination
  const total = filtered.length;
  const page = Math.max(1, query.page);
  const pageSize = Math.max(1, query.pageSize);
  const start = (page - 1) * pageSize;
  const items = filtered.slice(start, start + pageSize);

  const payload = {
    items,
    meta: {
      total,
      counts_by_status,
      near_payout_due_count,
    },
  };

  return withMockLatency(
    () => ({
      data: payload,
      meta: {},
    }),
    signal,
    200
  );
}

export async function mockGetSettlementDetail(
  id: string,
  signal?: AbortSignal
): Promise<ApiResponse<SettlementRowDto>> {
  if (signal?.aborted) {
    throw new DOMException("Aborted", "AbortError");
  }

  const found = settlementsStore.find((s) => s.id === id);
  if (!found) {
    throw new Error("Không tìm thấy quyết toán.");
  }

  return withMockLatency(
    () => ({
      data: found,
      meta: {},
    }),
    signal,
    150
  );
}
