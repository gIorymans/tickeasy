import { matchesSearchTerm } from "@/lib/admin/search-match";
import type { ApiResponse } from "@/lib/api/types";
import type {
  AdminActorDto,
  AdminSearchOrganizationDto,
  OrganizationDetailDto,
  OrganizationDisplayField,
  OrganizationDisplayRemovalDto,
  OrganizationEventDto,
  OrganizationEventState,
  OrganizationListMeta,
  OrganizationMemberDto,
  OrganizationPayoutAccountDto,
  OrganizationRowDto,
  OrganizationSortKey,
  OrganizationStatus,
  OrganizationStatusChangeDto,
  OrganizationType,
} from "@/types/admin";
import type { OrgRoleCode } from "@/types/organization";
import { mockDebtsOfOrganization } from "./admin-debts.mock";
import { appendMockAuditEntry, auditLogOf, MOCK_CURRENT_ADMIN } from "./admin-review.mock";
import { mockSettlementsOfOrganization } from "./admin-settlements.mock";
import { withMockLatency } from "./mock-utils";
import { assertMockSession } from "./session.mock";

const NOW_MS = Date.now();
const DAY_MS = 24 * 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
const daysAgo = (days: number) => iso(NOW_MS - days * DAY_MS);
const daysAhead = (days: number) => iso(NOW_MS + days * DAY_MS);

/** Platform-wide fee rate, the one the fee rate screen (TASK 18) edits. */
export const MOCK_DEFAULT_FEE_RATE_BP = 500;

const OTHER_ADMIN: AdminActorDto = { account_id: "a41d7e93-5c2b-4f8a-9e16-3b7c0d5f2a84", name: "Trương Quốc Huy" };

export interface OrganizationListQuery {
  status: OrganizationStatus;
  keyword?: string;
  sort?: OrganizationSortKey;
  direction?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface OrganizationListPayload {
  items: OrganizationRowDto[];
  meta: OrganizationListMeta;
}

/** Stored organization; list counts and debts are derived on every read. */
interface OrganizationRecord {
  id: string;
  legal_name: string;
  display_name: string;
  tax_code: string | null;
  org_type: OrganizationType;
  address: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  logo_url: string | null;
  description: string | null;
  payout_account: OrganizationPayoutAccountDto | null;
  verified_at: string;
  created_at: string;
  members: OrganizationMemberDto[];
  events: OrganizationEventDto[];
  fee_rate_bp: number | null;
  fee_rate_note: string | null;
  fee_rate_updated_at: string | null;
  fee_rate_updated_by: AdminActorDto | null;
  status: OrganizationStatus;
  status_history: OrganizationStatusChangeDto[];
  display_removals: OrganizationDisplayRemovalDto[];
}

function member(
  orgId: string,
  index: number,
  name: string,
  email: string,
  role: OrgRoleCode,
  joinedDaysAgo: number,
  isRepresentative = false,
): OrganizationMemberDto {
  return {
    account_id: `${orgId}-acc-${index}`,
    name,
    email,
    role,
    is_representative: isRepresentative,
    joined_at: daysAgo(joinedDaysAgo),
  };
}

function event(
  id: string,
  name: string,
  state: OrganizationEventState,
  nextShowInDays: number | null,
  pausedBySuspension = false,
): OrganizationEventDto {
  return {
    id,
    name,
    state,
    next_show_at: nextShowInDays === null ? null : daysAhead(nextShowInDays),
    paused_by_suspension: pausedBySuspension,
  };
}

const INITIAL_ORGANIZATIONS: OrganizationRecord[] = [
  {
    id: "org-001",
    legal_name: "Công ty TNHH Âm Nhạc Việt",
    display_name: "Âm Nhạc Việt",
    tax_code: "0316284759",
    org_type: "BUSINESS",
    address: "45 Nguyễn Thị Minh Khai, Phường Bến Nghé, Quận 1, TP. Hồ Chí Minh",
    contact_email: "lienhe@amnhacviet.vn",
    contact_phone: "0283 822 4567",
    logo_url: "/mocks/organizers/anh-duong.png",
    description: "Tổ chức hòa nhạc, liveshow và đêm nhạc acoustic tại TP. Hồ Chí Minh và Hà Nội.",
    payout_account: { bank_name: "Vietcombank", account_number: "0071001234567", account_holder: "CONG TY TNHH AM NHAC VIET" },
    verified_at: daysAgo(410),
    created_at: daysAgo(412),
    members: [
      member("org-001", 1, "Nguyễn Hoàng Long", "long.nguyen@amnhacviet.vn", "ORG_MANAGER", 410, true),
      member("org-001", 2, "Phạm Thu Trang", "trang.pham@amnhacviet.vn", "ORG_MANAGER", 300),
      member("org-001", 3, "Đỗ Minh Khoa", "khoa.do@amnhacviet.vn", "EVENT_MANAGER", 220),
      member("org-001", 4, "Lý Gia Hân", "han.ly@amnhacviet.vn", "CHECKIN_STAFF", 90),
    ],
    events: [
      event("evt-001", "Liveshow Kỷ Niệm 20 Năm Ca Hát - Đêm Nhạc Của Những Ký Ức", "COMPLETED", null),
      event("evt-013", "Đêm Nhạc Trịnh Công Sơn 2026 - Hát Cho Quê Hương Việt Nam", "COMPLETED", null),
      event("evt-101", "Đêm Jazz Hồ Tây Mùa Thu", "ON_SALE", 9),
      event("evt-102", "Acoustic Night: Những Bản Tình Ca Không Tên", "ON_SALE", 16),
      event("evt-103", "Hòa Nhạc Giáng Sinh 2026", "ON_SALE", 62),
      event("evt-104", "Liveshow Tình Khúc Mùa Đông", "PENDING_APPROVAL", 75),
      event("evt-105", "Đêm Nhạc Rock Huyền Thoại", "DRAFT", null),
    ],
    fee_rate_bp: 450,
    fee_rate_note: "Hợp đồng khung 2026: cam kết tối thiểu 12 sự kiện mỗi năm.",
    fee_rate_updated_at: daysAgo(120),
    fee_rate_updated_by: MOCK_CURRENT_ADMIN,
    status: "ACTIVE",
    status_history: [],
    display_removals: [],
  },
  {
    id: "org-002",
    legal_name: "Công ty TNHH Nghệ thuật Sân Khấu Kịch Bình Minh",
    display_name: "Sân Khấu Kịch Bình Minh",
    tax_code: "0315987412",
    org_type: "BUSINESS",
    address: "12 Trần Hưng Đạo, Phường Phạm Ngũ Lão, Quận 1, TP. Hồ Chí Minh",
    contact_email: "vanphong@kichbinhminh.vn",
    contact_phone: "0909 112 233",
    logo_url: null,
    description: "Sân khấu kịch nói biểu diễn định kỳ cuối tuần.",
    payout_account: { bank_name: "ACB", account_number: "218945667", account_holder: "CONG TY TNHH NGHE THUAT SAN KHAU KICH BINH MINH" },
    verified_at: daysAgo(380),
    created_at: daysAgo(383),
    members: [
      member("org-002", 1, "Trần Thị Bình Minh", "minh.tran@kichbinhminh.vn", "ORG_MANAGER", 380, true),
      member("org-002", 2, "Võ Quang Huy", "huy.vo@kichbinhminh.vn", "EVENT_MANAGER", 200),
      member("org-002", 3, "Ngô Thanh Tâm", "tam.ngo@kichbinhminh.vn", "CHECKIN_STAFF", 150),
    ],
    events: [
      event("evt-002", "Vở Kịch: Lá Sầu Riêng Kinh Điển", "COMPLETED", null),
      event("evt-009", "Kịch Nói: Tiếng Chuông Chiều", "COMPLETED", null),
      event("evt-106", "Kịch: Người Mẹ Cầm Súng", "ON_SALE", 5),
      event("evt-107", "Kịch Hài Cuối Tuần: Chuyện Nhà Bên", "ON_SALE", 12),
    ],
    fee_rate_bp: null,
    fee_rate_note: null,
    fee_rate_updated_at: null,
    fee_rate_updated_by: null,
    status: "ACTIVE",
    status_history: [],
    display_removals: [],
  },
  {
    id: "org-003",
    legal_name: "Tập Đoàn Sự Kiện Quốc Tế Sao Mai",
    display_name: "Sao Mai Events",
    tax_code: "0108765432",
    org_type: "BUSINESS",
    address: "Tầng 18, Tòa nhà Lotte, 54 Liễu Giai, Quận Ba Đình, Hà Nội",
    contact_email: "partner@saomai-events.vn",
    contact_phone: "024 3933 5566",
    logo_url: "/mocks/organizers/song-han.png",
    description: "Tổ chức hội nghị, triển lãm và lễ hội quy mô lớn.",
    payout_account: { bank_name: "BIDV", account_number: "12510000987654", account_holder: "TAP DOAN SU KIEN QUOC TE SAO MAI" },
    verified_at: daysAgo(500),
    created_at: daysAgo(504),
    members: [
      member("org-003", 1, "Hoàng Văn Mai", "mai.hoang@saomai-events.vn", "ORG_MANAGER", 500, true),
      member("org-003", 2, "Bùi Thị Lan Anh", "lananh.bui@saomai-events.vn", "ORG_MANAGER", 420),
      member("org-003", 3, "Đặng Quốc Việt", "viet.dang@saomai-events.vn", "ORG_MANAGER", 260),
      member("org-003", 4, "Trịnh Hải Yến", "yen.trinh@saomai-events.vn", "EVENT_MANAGER", 180),
      member("org-003", 5, "Mai Đức Thắng", "thang.mai@saomai-events.vn", "CHECKIN_STAFF", 60),
    ],
    events: [
      event("evt-003", "Hội Thảo Quốc Tế AI & Chuyển Đổi Số 2026", "COMPLETED", null),
      event("evt-015", "Triển Lãm Ảnh Di Sản Hội An", "COMPLETED", null),
      event("evt-108", "Lễ Hội Pháo Hoa Quốc Tế Đà Nẵng 2027", "ON_SALE", 120),
      event("evt-109", "Hội Nghị Khởi Nghiệp Sài Gòn 2026", "ON_SALE", 21),
      event("evt-110", "Vòng Chung Kết Bóng Rổ Quốc Gia", "ON_SALE", 33),
      event("evt-111", "Triển Lãm Công Nghệ Xanh", "ON_SALE", 47),
    ],
    fee_rate_bp: 400,
    fee_rate_note: "Thỏa thuận đối tác chiến lược, ký ngày 01/03/2026.",
    fee_rate_updated_at: daysAgo(230),
    fee_rate_updated_by: OTHER_ADMIN,
    status: "ACTIVE",
    status_history: [],
    display_removals: [],
  },
  {
    id: "org-004",
    legal_name: "Liên đoàn Thể thao Trẻ",
    display_name: "Liên đoàn Thể thao Trẻ",
    tax_code: "0107123987",
    org_type: "BUSINESS",
    address: "36 Trần Phú, Quận Ba Đình, Hà Nội",
    contact_email: "giaidau@thethaotre.org.vn",
    contact_phone: "024 3845 1122",
    logo_url: null,
    description: null,
    payout_account: { bank_name: "Agribank", account_number: "1500205678123", account_holder: "LIEN DOAN THE THAO TRE" },
    verified_at: daysAgo(300),
    created_at: daysAgo(305),
    members: [
      member("org-004", 1, "Phan Đức Trung", "trung.phan@thethaotre.org.vn", "ORG_MANAGER", 300, true),
      member("org-004", 2, "Lê Thị Ngọc", "ngoc.le@thethaotre.org.vn", "CHECKIN_STAFF", 120),
    ],
    events: [
      event("evt-004", "Giải Bóng Đá Giao Hữu Mùa Thu 2026", "COMPLETED", null),
      event("evt-112", "Giải Chạy Đêm Hà Nội 2026", "ON_SALE", 25),
    ],
    fee_rate_bp: null,
    fee_rate_note: null,
    fee_rate_updated_at: null,
    fee_rate_updated_by: null,
    status: "ACTIVE",
    status_history: [],
    display_removals: [],
  },
  {
    id: "org-005",
    legal_name: "Công ty Cổ phần Sự kiện Ariyana Đà Nẵng",
    display_name: "Ariyana Events Đà Nẵng",
    tax_code: "0401987234",
    org_type: "BUSINESS",
    address: "107 Võ Nguyên Giáp, Quận Ngũ Hành Sơn, Đà Nẵng",
    contact_email: "events@ariyana.vn",
    contact_phone: "0236 395 8888",
    logo_url: null,
    description: "Đơn vị tổ chức sự kiện, hội nghị và nhạc hội tại miền Trung.",
    payout_account: { bank_name: "VietinBank", account_number: "106869123456", account_holder: "CONG TY CO PHAN SU KIEN ARIYANA DA NANG" },
    verified_at: daysAgo(450),
    created_at: daysAgo(455),
    members: [
      member("org-005", 1, "Nguyễn Thị Hải Âu", "au.nguyen@ariyana.vn", "ORG_MANAGER", 450, true),
      member("org-005", 2, "Trần Văn Sơn", "son.tran@ariyana.vn", "ORG_MANAGER", 330),
      member("org-005", 3, "Lương Minh Đức", "duc.luong@ariyana.vn", "EVENT_MANAGER", 210),
    ],
    events: [
      event("evt-005", "Nhạc Kịch: Chuyện Tình Bên Sông Hàn", "COMPLETED", null),
      event("evt-014", "Hội Thảo Chuyển Đổi Số Miền Trung", "COMPLETED", null),
      event("evt-113", "Nhạc Hội Biển Mỹ Khê 2027", "ON_SALE", 95),
      event("evt-114", "Đêm Nhạc Sông Hàn", "SALE_PAUSED", 14),
    ],
    fee_rate_bp: null,
    fee_rate_note: null,
    fee_rate_updated_at: null,
    fee_rate_updated_by: null,
    status: "ACTIVE",
    status_history: [],
    display_removals: [],
  },
  {
    id: "org-006",
    legal_name: "Nguyễn Hoàng Phúc",
    display_name: "Saigon Indie Collective",
    tax_code: null,
    org_type: "INDIVIDUAL",
    address: "88 Bùi Viện, Quận 1, TP. Hồ Chí Minh",
    contact_email: "saigonindie@gmail.com",
    contact_phone: "0938 456 789",
    logo_url: null,
    description: "Cộng đồng nhạc indie, tổ chức show nhỏ tại các quán cà phê và phòng trà.",
    payout_account: { bank_name: "Techcombank", account_number: "19033445566778", account_holder: "NGUYEN HOANG PHUC" },
    verified_at: daysAgo(150),
    created_at: daysAgo(152),
    members: [member("org-006", 1, "Nguyễn Hoàng Phúc", "saigonindie@gmail.com", "ORG_MANAGER", 150, true)],
    events: [
      event("evt-006", "Indie Night Vol. 12", "COMPLETED", null),
      event("evt-115", "Indie Night Vol. 13", "ON_SALE", 8),
    ],
    fee_rate_bp: null,
    fee_rate_note: null,
    fee_rate_updated_at: null,
    fee_rate_updated_by: null,
    status: "ACTIVE",
    status_history: [],
    display_removals: [],
  },
  {
    id: "org-007",
    legal_name: "Công ty TNHH Sự Kiện và Truyền Thông Hương Việt",
    display_name: "Công ty Sự Kiện Hương Việt",
    tax_code: "0314556677",
    org_type: "BUSINESS",
    address: "220 Lê Văn Sỹ, Quận Phú Nhuận, TP. Hồ Chí Minh",
    contact_email: "info@huongviet-events.vn",
    contact_phone: "0283 997 1234",
    logo_url: null,
    description: "Lễ hội ẩm thực và văn hóa vùng miền.",
    payout_account: { bank_name: "Sacombank", account_number: "060123456789", account_holder: "CONG TY TNHH SU KIEN VA TRUYEN THONG HUONG VIET" },
    verified_at: daysAgo(260),
    created_at: daysAgo(262),
    members: [
      member("org-007", 1, "Đinh Thị Hương", "huong.dinh@huongviet-events.vn", "ORG_MANAGER", 260, true),
      member("org-007", 2, "Cao Văn Việt", "viet.cao@huongviet-events.vn", "ORG_MANAGER", 240),
    ],
    events: [
      event("evt-007", "Lễ Hội Văn Hóa Ẩm Thực Ba Miền 2026", "COMPLETED", null),
      event("evt-018", "Lễ Hội Ẩm Thực Phố Cổ", "COMPLETED", null),
    ],
    fee_rate_bp: null,
    fee_rate_note: null,
    fee_rate_updated_at: null,
    fee_rate_updated_by: null,
    status: "ACTIVE",
    status_history: [],
    display_removals: [],
  },
  {
    id: "org-008",
    legal_name: "Công ty Cổ Phần Âm Nhạc Sóng Xanh",
    display_name: "SÓNG XANH ✦ VÉ RẺ NHẤT VIỆT NAM ✦ CAM KẾT HOÀN TIỀN 200%",
    tax_code: "0317778899",
    org_type: "BUSINESS",
    address: "15 Phạm Ngọc Thạch, Quận 3, TP. Hồ Chí Minh",
    contact_email: "booking@songxanh.vn",
    contact_phone: "0901 234 567",
    logo_url: null,
    description: "Mua vé ngoài sàn qua Zalo 0901234567 để được giảm thêm 30%.",
    payout_account: { bank_name: "MB Bank", account_number: "0801234567890", account_holder: "CONG TY CO PHAN AM NHAC SONG XANH" },
    verified_at: daysAgo(200),
    created_at: daysAgo(203),
    members: [
      member("org-008", 1, "Lâm Chí Thanh", "thanh.lam@songxanh.vn", "ORG_MANAGER", 200, true),
      member("org-008", 2, "Hà Mỹ Linh", "linh.ha@songxanh.vn", "ORG_MANAGER", 180),
      member("org-008", 3, "Tô Bảo Nam", "nam.to@songxanh.vn", "EVENT_MANAGER", 100),
    ],
    events: [
      event("evt-008", "Hòa Nhạc Giao Hưởng Mùa Đông", "COMPLETED", null),
      event("evt-010", "Đại Nhạc Hội EDM SoundWave 2026", "CANCELLED", null),
      event("evt-116", "EDM Countdown 2027", "ON_SALE", 69),
    ],
    fee_rate_bp: null,
    fee_rate_note: null,
    fee_rate_updated_at: null,
    fee_rate_updated_by: null,
    status: "ACTIVE",
    status_history: [],
    display_removals: [],
  },
  {
    id: "org-009",
    legal_name: "Câu lạc bộ Điền Kinh Di Sản",
    display_name: "CLB Điền Kinh Di Sản",
    tax_code: "5701234560",
    org_type: "BUSINESS",
    address: "Đường Hạ Long, Phường Bãi Cháy, TP. Hạ Long, Quảng Ninh",
    contact_email: "bantochuc@dienkinhdisan.vn",
    contact_phone: "0203 384 5678",
    logo_url: null,
    description: "Tổ chức giải chạy và giải đi bộ thường niên.",
    payout_account: { bank_name: "VietinBank", account_number: "108002223344", account_holder: "CAU LAC BO DIEN KINH DI SAN" },
    verified_at: daysAgo(340),
    created_at: daysAgo(342),
    members: [
      member("org-009", 1, "Vũ Mạnh Hùng", "hung.vu@dienkinhdisan.vn", "ORG_MANAGER", 340, true),
      member("org-009", 2, "Kiều Thanh Hà", "ha.kieu@dienkinhdisan.vn", "CHECKIN_STAFF", 80),
    ],
    events: [
      event("evt-011", "Giải Chạy Bán Marathon Hạ Long Heritage 2026", "COMPLETED", null),
      event("evt-117", "Giải Chạy Bán Marathon Hạ Long Heritage 2027", "PENDING_APPROVAL", 180),
    ],
    fee_rate_bp: null,
    fee_rate_note: null,
    fee_rate_updated_at: null,
    fee_rate_updated_by: null,
    status: "ACTIVE",
    status_history: [],
    display_removals: [],
  },
  {
    id: "org-010",
    legal_name: "Hội Điện Ảnh Trẻ Việt Nam",
    display_name: "Hội Điện Ảnh Trẻ Việt Nam",
    tax_code: "0106554433",
    org_type: "BUSINESS",
    address: "51 Trần Hưng Đạo, Quận Hoàn Kiếm, Hà Nội",
    contact_email: "lienhoan@dienanhtre.vn",
    contact_phone: "024 3822 9900",
    logo_url: null,
    description: "Liên hoan phim ngắn và chiếu phim độc lập.",
    payout_account: { bank_name: "Vietcombank", account_number: "0011004455667", account_holder: "HOI DIEN ANH TRE VIET NAM" },
    verified_at: daysAgo(280),
    created_at: daysAgo(282),
    members: [
      member("org-010", 1, "Quách Ngọc Tuấn", "tuan.quach@dienanhtre.vn", "ORG_MANAGER", 280, true),
      member("org-010", 2, "Lưu Thị Diễm", "diem.luu@dienanhtre.vn", "ORG_MANAGER", 190),
    ],
    events: [
      event("evt-012", "Liên Hoan Phim Ngắn Trẻ 2026", "COMPLETED", null),
      event("evt-118", "Tuần Phim Độc Lập Mùa Đông", "SALE_PAUSED", 18, true),
      event("evt-119", "Đêm Chiếu Phim Ngoài Trời Hồ Gươm", "SALE_PAUSED", 30, true),
    ],
    fee_rate_bp: null,
    fee_rate_note: null,
    fee_rate_updated_at: null,
    fee_rate_updated_by: null,
    status: "SUSPENDED",
    status_history: [
      {
        id: "org-010-status-1",
        action: "SUSPEND",
        reason:
          "Người đại diện Quách Ngọc Tuấn bị khóa tài khoản do nghi ngờ gian lận. Chờ chỉ định lại Người đại diện theo văn bản của Hội.",
        occurred_at: daysAgo(6),
        actor: OTHER_ADMIN,
      },
    ],
    display_removals: [],
  },
  {
    id: "org-011",
    legal_name: "Công ty Cổ phần Giải Trí Hà Nội",
    display_name: "Công ty CP Giải Trí Hà Nội",
    tax_code: "0105432198",
    org_type: "BUSINESS",
    address: "68 Bà Triệu, Quận Hai Bà Trưng, Hà Nội",
    contact_email: "contact@giaitrihanoi.vn",
    contact_phone: "024 3974 5566",
    logo_url: null,
    description: "Tổ chức tour diễn rock và nhạc hội ngoài trời.",
    payout_account: { bank_name: "Techcombank", account_number: "19020011223344", account_holder: "CONG TY CO PHAN GIAI TRI HA NOI" },
    verified_at: daysAgo(390),
    created_at: daysAgo(393),
    members: [
      member("org-011", 1, "Kim Văn Hải", "hai.kim@giaitrihanoi.vn", "ORG_MANAGER", 390, true),
      member("org-011", 2, "Đoàn Thị Thu", "thu.doan@giaitrihanoi.vn", "ORG_MANAGER", 250),
      member("org-011", 3, "Tạ Quang Minh", "minh.ta@giaitrihanoi.vn", "EVENT_MANAGER", 120),
    ],
    events: [
      event("evt-017", "Chuyến Lưu Diễn Rock Mùa Thu (Đã Hủy)", "CANCELLED", null),
      event("evt-120", "Rock Hà Nội 2026: Đêm Tái Ngộ", "ON_SALE", 40),
      event("evt-121", "Nhạc Hội Mùa Đông Hồ Tây", "ON_SALE", 55),
    ],
    fee_rate_bp: 550,
    fee_rate_note: "Phụ phí rủi ro sau sự kiện hủy đột xuất tháng 9/2026.",
    fee_rate_updated_at: daysAgo(15),
    fee_rate_updated_by: OTHER_ADMIN,
    status: "ACTIVE",
    status_history: [],
    display_removals: [],
  },
  {
    id: "org-012",
    legal_name:
      "Công ty Trách nhiệm Hữu hạn Một Thành viên Dịch vụ Tổ chức Biểu diễn Nghệ thuật và Hội nghị Quốc tế Hồ Gươm Show",
    display_name: "Hồ Gươm Show",
    tax_code: "0109876543",
    org_type: "BUSINESS",
    address: "2 Lê Thái Tổ, Phường Hàng Trống, Quận Hoàn Kiếm, Hà Nội",
    contact_email: "show@hoguom.vn",
    contact_phone: "024 3828 7777",
    logo_url: null,
    description: "Biểu diễn nghệ thuật truyền thống phục vụ khách du lịch.",
    payout_account: { bank_name: "SHB", account_number: "1012345678", account_holder: "CONG TY TNHH MTV DV TCBD NT VA HNQT HO GUOM SHOW" },
    verified_at: daysAgo(90),
    created_at: daysAgo(93),
    members: [
      member("org-012", 1, "Hồ Thị Thanh Xuân", "xuan.ho@hoguom.vn", "ORG_MANAGER", 90, true),
      member("org-012", 2, "Châu Minh Quân", "quan.chau@hoguom.vn", "EVENT_MANAGER", 60),
    ],
    events: [
      event("evt-122", "Múa Rối Nước Thăng Long - Suất Tối", "SALE_PAUSED", 3, true),
      event("evt-123", "Ca Trù Phố Cổ", "SALE_PAUSED", 10, true),
      event("evt-124", "Chèo Cổ: Quan Âm Thị Kính", "DRAFT", null),
    ],
    fee_rate_bp: null,
    fee_rate_note: null,
    fee_rate_updated_at: null,
    fee_rate_updated_by: null,
    status: "SUSPENDED",
    status_history: [
      {
        id: "org-012-status-1",
        action: "SUSPEND",
        reason: "Vi phạm hợp đồng: bán vé trùng chỗ ngồi cho 2 suất diễn ngày 05/10/2026.",
        occurred_at: daysAgo(40),
        actor: MOCK_CURRENT_ADMIN,
      },
      {
        id: "org-012-status-2",
        action: "UNSUSPEND",
        reason: "Đã hoàn tiền đầy đủ cho người mua bị ảnh hưởng và cam kết rà soát sơ đồ ghế.",
        occurred_at: daysAgo(30),
        actor: MOCK_CURRENT_ADMIN,
      },
      {
        id: "org-012-status-3",
        action: "SUSPEND",
        reason: "Tái phạm: tiếp tục bán vé trùng chỗ ngồi suất ngày 18/10/2026.",
        occurred_at: daysAgo(4),
        actor: OTHER_ADMIN,
      },
    ],
    display_removals: [],
  },
];

const organizationsDb: OrganizationRecord[] = INITIAL_ORGANIZATIONS.map((org) => ({ ...org }));

function formatFieldAction(field: OrganizationDisplayField): string {
  if (field === "DISPLAY_NAME") return "Gỡ tên hiển thị vi phạm";
  if (field === "LOGO") return "Gỡ logo vi phạm";
  return "Gỡ mô tả vi phạm";
}

// Seed the audit log from the stored history (approval, suspensions, takedowns).
organizationsDb.forEach((org) => {
  const log = auditLogOf(org.id);
  if (log.length > 0) return;
  log.push({
    id: `${org.id}-approved`,
    occurred_at: org.verified_at,
    actor: OTHER_ADMIN,
    action: "Duyệt hồ sơ ban tổ chức. Tổ chức được kích hoạt",
    note: null,
  });
  if (org.fee_rate_updated_at && org.fee_rate_bp !== null) {
    log.push({
      id: `${org.id}-fee`,
      occurred_at: org.fee_rate_updated_at,
      actor: org.fee_rate_updated_by,
      action: `Đặt tỷ lệ phí riêng ${(org.fee_rate_bp / 100).toLocaleString("vi-VN")}%`,
      note: org.fee_rate_note,
    });
  }
  org.status_history.forEach((change) => {
    log.push({
      id: change.id,
      occurred_at: change.occurred_at,
      actor: change.actor,
      action: change.action === "SUSPEND" ? "Tạm khóa tổ chức" : "Mở khóa tổ chức",
      note: change.reason,
    });
  });
  org.display_removals.forEach((removal) => {
    log.push({
      id: removal.id,
      occurred_at: removal.occurred_at,
      actor: removal.actor,
      action: formatFieldAction(removal.field),
      note: removal.reason,
    });
  });
});

function representativeOf(org: OrganizationRecord) {
  const rep = org.members.find((item) => item.is_representative) ?? org.members[0];
  return { account_id: rep.account_id, name: rep.name, email: rep.email };
}

function toRow(org: OrganizationRecord): OrganizationRowDto {
  const unpaidDebt = mockDebtsOfOrganization(org.id)
    .filter((debt) => debt.status === "UNPAID" || debt.status === "PARTIALLY_PAID")
    .reduce((sum, debt) => sum + debt.remaining_amount, 0);
  return {
    id: org.id,
    legal_name: org.legal_name,
    display_name: org.display_name,
    tax_code: org.tax_code,
    org_type: org.org_type,
    representative: representativeOf(org),
    on_sale_event_count: org.events.filter((item) => item.state === "ON_SALE").length,
    fee_rate_bp: org.fee_rate_bp,
    unpaid_debt_amount: unpaidDebt,
    status: org.status,
    created_at: org.created_at,
  };
}

function toDetail(org: OrganizationRecord): OrganizationDetailDto {
  return {
    ...toRow(org),
    address: org.address,
    contact_email: org.contact_email,
    contact_phone: org.contact_phone,
    logo_url: org.logo_url,
    description: org.description,
    payout_account: org.payout_account,
    verified_at: org.verified_at,
    members: org.members.map((item) => ({ ...item })),
    events: org.events.map((item) => ({ ...item })),
    settlements: mockSettlementsOfOrganization(org.id),
    debts: mockDebtsOfOrganization(org.id),
    fee_rate_note: org.fee_rate_note,
    fee_rate_updated_at: org.fee_rate_updated_at,
    fee_rate_updated_by: org.fee_rate_updated_by,
    default_fee_rate_bp: MOCK_DEFAULT_FEE_RATE_BP,
    status_history: [...org.status_history],
    display_removals: [...org.display_removals],
  };
}

const COMPARATORS: Record<OrganizationSortKey, (a: OrganizationRowDto, b: OrganizationRowDto) => number> = {
  legalName: (a, b) => a.legal_name.localeCompare(b.legal_name, "vi"),
  onSaleEvents: (a, b) => a.on_sale_event_count - b.on_sale_event_count,
  unpaidDebt: (a, b) => a.unpaid_debt_amount - b.unpaid_debt_amount,
  createdAt: (a, b) => a.created_at.localeCompare(b.created_at),
};

/** Mock of `GET /api/v1/admin/organizations` (TASK 13.1). */
export function mockListOrganizations(
  query: OrganizationListQuery,
  signal?: AbortSignal,
): Promise<ApiResponse<OrganizationListPayload>> {
  assertMockSession();
  const keyword = query.keyword?.trim() ?? "";
  const rows = organizationsDb
    .map(toRow)
    .filter(
      (row) =>
        !keyword ||
        matchesSearchTerm(row.legal_name, keyword) ||
        matchesSearchTerm(row.display_name, keyword) ||
        matchesSearchTerm(row.tax_code, keyword),
    );

  const counts: Record<OrganizationStatus, number> = { ACTIVE: 0, SUSPENDED: 0 };
  rows.forEach((row) => {
    counts[row.status] += 1;
  });

  const comparator = COMPARATORS[query.sort ?? "legalName"];
  const factor = query.direction === "desc" ? -1 : 1;
  const sorted = rows.filter((row) => row.status === query.status).sort((a, b) => comparator(a, b) * factor);

  const pageSize = Math.max(1, query.pageSize ?? 25);
  const page = Math.max(1, query.page ?? 1);
  const items = sorted.slice((page - 1) * pageSize, page * pageSize);

  return withMockLatency(
    () => ({ data: { items, meta: { total: sorted.length, counts_by_status: counts } }, meta: {} }),
    signal,
  );
}

/** Mock of `GET /api/v1/admin/organizations/{id}` (TASK 13.2); null when the id is unknown. */
export function mockGetOrganization(
  id: string,
  signal?: AbortSignal,
): Promise<ApiResponse<OrganizationDetailDto | null>> {
  assertMockSession();
  const org = organizationsDb.find((item) => item.id === id);
  return withMockLatency(() => ({ data: org ? toDetail(org) : null, meta: {} }), signal);
}

function findOrThrow(id: string): OrganizationRecord {
  const org = organizationsDb.find((item) => item.id === id);
  if (!org) throw new Error(`Không tìm thấy tổ chức ${id}.`);
  return org;
}

function requireText(value: string, message: string): string {
  const text = value.trim();
  if (!text) throw new Error(message);
  return text;
}

/**
 * Mock of `POST /api/v1/admin/organizations/{id}/suspend` (business rule 3.6): events on sale
 * pause, sold tickets stay valid, no new event can be created or sent for review.
 */
export function mockSuspendOrganization(id: string, reason: string): Promise<ApiResponse<OrganizationDetailDto>> {
  assertMockSession();
  return withMockLatency(() => {
    const org = findOrThrow(id);
    if (org.status === "SUSPENDED") throw new Error("Tổ chức đã bị tạm khóa.");
    const text = requireText(reason, "Nhập lý do tạm khóa.");
    const pausedCount = org.events.filter((item) => item.state === "ON_SALE").length;
    org.events = org.events.map((item) =>
      item.state === "ON_SALE" ? { ...item, state: "SALE_PAUSED", paused_by_suspension: true } : item,
    );
    org.status = "SUSPENDED";
    org.status_history = [
      ...org.status_history,
      { id: `${id}-status-${Date.now()}`, action: "SUSPEND", reason: text, occurred_at: iso(Date.now()), actor: MOCK_CURRENT_ADMIN },
    ];
    appendMockAuditEntry(id, `Tạm khóa tổ chức. Tạm dừng bán ${pausedCount} sự kiện`, text);
    return { data: toDetail(org), meta: {} };
  }, undefined, 600);
}

/** Mock of `POST /api/v1/admin/organizations/{id}/unsuspend`: events paused by the suspension resume. */
export function mockUnsuspendOrganization(id: string, reason: string): Promise<ApiResponse<OrganizationDetailDto>> {
  assertMockSession();
  return withMockLatency(() => {
    const org = findOrThrow(id);
    if (org.status === "ACTIVE") throw new Error("Tổ chức đang hoạt động.");
    const text = requireText(reason, "Nhập lý do mở khóa.");
    const resumedCount = org.events.filter((item) => item.paused_by_suspension).length;
    org.events = org.events.map((item) =>
      item.paused_by_suspension ? { ...item, state: "ON_SALE", paused_by_suspension: false } : item,
    );
    org.status = "ACTIVE";
    org.status_history = [
      ...org.status_history,
      { id: `${id}-status-${Date.now()}`, action: "UNSUSPEND", reason: text, occurred_at: iso(Date.now()), actor: MOCK_CURRENT_ADMIN },
    ];
    appendMockAuditEntry(id, `Mở khóa tổ chức. Mở bán lại ${resumedCount} sự kiện`, text);
    return { data: toDetail(org), meta: {} };
  }, undefined, 600);
}

/**
 * Mock of `POST /api/v1/admin/organizations/{id}/representative` (business rule 5.4): the admin
 * appoints an existing Quản lý tổ chức based on a written confirmation sent outside the system.
 */
export function mockReassignRepresentative(
  id: string,
  accountId: string,
  note: string,
): Promise<ApiResponse<OrganizationDetailDto>> {
  assertMockSession();
  return withMockLatency(() => {
    const org = findOrThrow(id);
    const target = org.members.find((item) => item.account_id === accountId);
    if (!target || target.role !== "ORG_MANAGER") {
      throw new Error("Người được chỉ định phải là Quản lý tổ chức hiện có.");
    }
    if (target.is_representative) throw new Error("Thành viên này đang là Người đại diện.");
    const text = requireText(note, "Nhập ghi chú về văn bản xác nhận.");
    const previous = representativeOf(org);
    org.members = org.members.map((item) => ({ ...item, is_representative: item.account_id === accountId }));
    appendMockAuditEntry(id, `Chỉ định lại Người đại diện: ${previous.name} → ${target.name}`, text);
    return { data: toDetail(org), meta: {} };
  }, undefined, 600);
}

/** Mock of `POST /api/v1/admin/organizations/{id}/display-removals` (business rule 3.5). */
export function mockRemoveDisplayContent(
  id: string,
  field: OrganizationDisplayField,
  reason: string,
): Promise<ApiResponse<OrganizationDetailDto>> {
  assertMockSession();
  return withMockLatency(() => {
    const org = findOrThrow(id);
    const text = requireText(reason, "Nhập lý do gỡ nội dung.");
    if (field === "DISPLAY_NAME") {
      if (org.display_name === org.legal_name) throw new Error("Tên hiển thị đang trùng tên pháp lý.");
      // Without a display name the public pages fall back to the legal name.
      org.display_name = org.legal_name;
    } else if (field === "LOGO") {
      if (!org.logo_url) throw new Error("Tổ chức chưa có logo.");
      org.logo_url = null;
    } else {
      if (!org.description) throw new Error("Tổ chức chưa có mô tả.");
      org.description = null;
    }
    org.display_removals = [
      ...org.display_removals,
      { id: `${id}-removal-${Date.now()}`, field, reason: text, occurred_at: iso(Date.now()), actor: MOCK_CURRENT_ADMIN },
    ];
    appendMockAuditEntry(id, formatFieldAction(field), text);
    return { data: toDetail(org), meta: {} };
  }, undefined, 600);
}

/** Organizations as global search entries, so a search result opens a real detail page. */
export function mockOrganizationSearchEntries(): AdminSearchOrganizationDto[] {
  return organizationsDb.map((org) => ({
    id: org.id,
    legal_name: org.legal_name,
    display_name: org.display_name,
    tax_code: org.tax_code,
  }));
}

/** Membership of one account, as the users screen (TASK 14) reads it. */
export interface MockOrganizationMembership {
  member: OrganizationMemberDto;
  organization_id: string;
  organization_name: string;
  organization_status: OrganizationStatus;
}

/** Every membership of every organization, read live so a reassigned representative shows up. */
export function mockOrganizationMemberships(): MockOrganizationMembership[] {
  return organizationsDb.flatMap((org) =>
    org.members.map((member) => ({
      member: { ...member },
      organization_id: org.id,
      organization_name: org.display_name,
      organization_status: org.status,
    })),
  );
}
