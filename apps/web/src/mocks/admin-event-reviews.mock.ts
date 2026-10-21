import { matchesSearchTerm } from "@/lib/admin/search-match";
import type { ApiResponse } from "@/lib/api/types";
import type {
  EventReviewListMeta,
  EventReviewRowDto,
  EventReviewSortKey,
  EventReviewStatus,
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

const NOW_MS = Date.now();
const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

export interface EventReviewListQuery {
  status: EventReviewStatus;
  keyword: string;
  organizer?: string | null;
  category?: string | null;
  city?: string | null;
  fromDate?: string | null;
  toDate?: string | null;
  assignee?: AssigneeFilter | null;
  sort: EventReviewSortKey;
  direction: "asc" | "desc";
  page: number;
  pageSize: number;
}

const INITIAL_EVENT_REVIEWS: EventReviewRowDto[] = [
  // 1-11: NEW_SUBMITTED (Sự kiện mới chờ duyệt)
  {
    id: "6712a101b2c3d4e5f6000001",
    event_name: "Vietnam Music Festival 2026 - Mùa Lễ Hội Mới",
    organizer_id: "org-001",
    organizer_name: "Công ty TNHH Âm Nhạc Việt",
    review_type: "NEW_EVENT",
    category_id: "cat-am-nhac",
    category_slug: "am-nhac",
    category_name: "Âm nhạc",
    city_code: "HCM",
    city_name: "TP. Hồ Chí Minh",
    venue_name: "Sân vận động Quân khu 7",
    submitted_at: iso(NOW_MS - 4 * HOUR_MS),
    nearest_performance_at: iso(NOW_MS + 4 * DAY_MS),
    sale_start_at: iso(NOW_MS + 1 * DAY_MS),
    status: "NEW_SUBMITTED",
    assignee: null,
    total_capacity: 15000,
    min_price: 450000,
    max_price: 2500000,
    session_count: 2,
    banner_url: "/mocks/events/dem-nhac-trinh-cong-son-2026.jpg",
  },
  {
    id: "6712a102b2c3d4e5f6000002",
    event_name: "Đêm Nhạc Trịnh Công Sơn - Biển Nhớ & Mùa Thu",
    organizer_id: "org-002",
    organizer_name: "Sân Khấu Kịch Bình Minh",
    review_type: "NEW_EVENT",
    category_id: "cat-am-nhac",
    category_slug: "am-nhac",
    category_name: "Âm nhạc",
    city_code: "HN",
    city_name: "Hà Nội",
    venue_name: "Nhà hát Lớn Hà Nội",
    submitted_at: iso(NOW_MS - 8 * HOUR_MS),
    nearest_performance_at: iso(NOW_MS + 6 * DAY_MS),
    sale_start_at: iso(NOW_MS + 2 * DAY_MS),
    status: "NEW_SUBMITTED",
    assignee: MOCK_CURRENT_ADMIN,
    total_capacity: 1200,
    min_price: 500000,
    max_price: 3000000,
    session_count: 3,
    banner_url: "/mocks/events/dem-nhac-trinh-cong-son-2026.jpg",
  },
  {
    id: "6712a103b2c3d4e5f6000003",
    event_name: "Vở Kịch: Cánh Đồng Bất Tận (Tái Diễn)",
    organizer_id: "org-003",
    organizer_name: "Công ty TNHH Kịch nói Tuổi Trẻ Sài Gòn",
    review_type: "NEW_EVENT",
    category_id: "cat-san-khau",
    category_slug: "san-khau",
    category_name: "Sân khấu",
    city_code: "HCM",
    city_name: "TP. Hồ Chí Minh",
    venue_name: "Sân khấu Kịch IDECAF",
    submitted_at: iso(NOW_MS - 14 * HOUR_MS),
    nearest_performance_at: iso(NOW_MS + 8 * DAY_MS),
    sale_start_at: iso(NOW_MS + 3 * DAY_MS),
    status: "NEW_SUBMITTED",
    assignee: null,
    total_capacity: 450,
    min_price: 250000,
    max_price: 600000,
    session_count: 5,
  },
  {
    id: "6712a104b2c3d4e5f6000004",
    event_name: "Giải Marathon Quốc Tế Di Sản Cần Thơ 2026",
    organizer_id: "org-004",
    organizer_name: "Công ty CP Thể thao Marathon Cửu Long",
    review_type: "NEW_EVENT",
    category_id: "cat-the-thao",
    category_slug: "the-thao",
    category_name: "Thể thao",
    city_code: "CT",
    city_name: "Cần Thơ",
    venue_name: "Công viên Sông Hậu & Bến Ninh Kiều",
    submitted_at: iso(NOW_MS - 1 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 15 * DAY_MS),
    sale_start_at: iso(NOW_MS + 2 * DAY_MS),
    status: "NEW_SUBMITTED",
    assignee: OTHER_ADMIN,
    total_capacity: 8000,
    min_price: 350000,
    max_price: 1200000,
    session_count: 1,
  },
  {
    id: "6712a105b2c3d4e5f6000005",
    event_name: "Diễn Đàn Chuyển Đổi Số Doanh Nghiệp 2026 (DX Summit)",
    organizer_id: "org-005",
    organizer_name: "Ariyana Events Đà Nẵng",
    review_type: "NEW_EVENT",
    category_id: "cat-hoi-thao",
    category_slug: "hoi-thao",
    category_name: "Hội thảo",
    city_code: "DN",
    city_name: "Đà Nẵng",
    venue_name: "Trung tâm Hội nghị Ariyana Đà Nẵng",
    submitted_at: iso(NOW_MS - 1.5 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 20 * DAY_MS),
    sale_start_at: iso(NOW_MS + 4 * DAY_MS),
    status: "NEW_SUBMITTED",
    assignee: null,
    total_capacity: 1500,
    min_price: 800000,
    max_price: 3500000,
    session_count: 2,
  },
  {
    id: "6712a106b2c3d4e5f6000006",
    event_name: "Triển Lãm Nghệ Thuật Đương Đại: Giấc Mơ Bản Địa",
    organizer_id: "org-006",
    organizer_name: "Công ty TNHH Nghệ thuật và Kịch nói Tuổi Trẻ Sài Gòn",
    review_type: "NEW_EVENT",
    category_id: "cat-trien-lam",
    category_slug: "trien-lam",
    category_name: "Triển lãm",
    city_code: "HCM",
    city_name: "TP. Hồ Chí Minh",
    venue_name: "The Factory Contemporary Arts Centre",
    submitted_at: iso(NOW_MS - 2 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 10 * DAY_MS),
    sale_start_at: null,
    status: "NEW_SUBMITTED",
    assignee: null,
    total_capacity: 3000,
    min_price: 150000,
    max_price: 300000,
    session_count: 14,
  },
  {
    id: "6712a107b2c3d4e5f6000007",
    event_name: "Lễ Hội Ẩm Thực và Bia Thủ Công Sài Gòn (Craft Beer Fest)",
    organizer_id: "org-007",
    organizer_name: "Công ty TNHH Sự Kiện Phương Nam",
    review_type: "NEW_EVENT",
    category_id: "cat-le-hoi",
    category_slug: "le-hoi",
    category_name: "Lễ hội",
    city_code: "HCM",
    city_name: "TP. Hồ Chí Minh",
    venue_name: "Khu Đô Thị Sala, TP. Thủ Đức",
    submitted_at: iso(NOW_MS - 2.5 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 12 * DAY_MS),
    sale_start_at: iso(NOW_MS + 3 * DAY_MS),
    status: "NEW_SUBMITTED",
    assignee: MOCK_CURRENT_ADMIN,
    total_capacity: 6000,
    min_price: 200000,
    max_price: 800000,
    session_count: 3,
  },
  {
    id: "6712a108b2c3d4e5f6000008",
    event_name: "Liveshow Hài Kịch: Cười Xuyên Màn Đêm với NSƯT Hoài Linh",
    organizer_id: "org-008",
    organizer_name: "Ticketbox Media JSC",
    review_type: "NEW_EVENT",
    category_id: "cat-hai-kich",
    category_slug: "hai-kich",
    category_name: "Hài kịch",
    city_code: "HN",
    city_name: "Hà Nội",
    venue_name: "Cung Văn hóa Hữu nghị Việt Xô",
    submitted_at: iso(NOW_MS - 3 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 18 * DAY_MS),
    sale_start_at: null,
    status: "NEW_SUBMITTED",
    assignee: null,
    total_capacity: 1100,
    min_price: 400000,
    max_price: 1800000,
    session_count: 2,
  },
  {
    id: "6712a109b2c3d4e5f6000009",
    event_name: "Acoustic Night: Những Mùa Đông Hà Nội Ký Ức",
    organizer_id: "org-009",
    organizer_name: "Công ty TNHH Âm nhạc Gió Bấc",
    review_type: "NEW_EVENT",
    category_id: "cat-am-nhac",
    category_slug: "am-nhac",
    category_name: "Âm nhạc",
    city_code: "HN",
    city_name: "Hà Nội",
    venue_name: "Phòng trà Swing Lounge",
    submitted_at: iso(NOW_MS - 3.2 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 7 * DAY_MS),
    sale_start_at: iso(NOW_MS + 1 * DAY_MS),
    status: "NEW_SUBMITTED",
    assignee: THIRD_ADMIN,
    total_capacity: 300,
    min_price: 350000,
    max_price: 750000,
    session_count: 4,
  },
  {
    id: "6712a110b2c3d4e5f6000010",
    event_name: "Hội Chợ Sách Quốc Tế Sông Hàn 2026",
    organizer_id: "org-005",
    organizer_name: "Ariyana Events Đà Nẵng",
    review_type: "NEW_EVENT",
    category_id: "cat-le-hoi",
    category_slug: "le-hoi",
    category_name: "Lễ hội",
    city_code: "DN",
    city_name: "Đà Nẵng",
    venue_name: "Công viên Bờ Đông Cầu Rồng",
    submitted_at: iso(NOW_MS - 4 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 25 * DAY_MS),
    sale_start_at: null,
    status: "NEW_SUBMITTED",
    assignee: null,
    total_capacity: 10000,
    min_price: 50000,
    max_price: 150000,
    session_count: 5,
  },
  {
    id: "6712a111b2c3d4e5f6000011",
    event_name: "Workshop: Nghệ Thuật Pha Chế Cà Phê Specialty Việt Nam",
    organizer_id: "org-010",
    organizer_name: "Hộ kinh doanh Phòng trà Bến Thành",
    review_type: "NEW_EVENT",
    category_id: "cat-hoi-thao",
    category_slug: "hoi-thao",
    category_name: "Hội thảo",
    city_code: "HCM",
    city_name: "TP. Hồ Chí Minh",
    venue_name: "The Workshop Specialty Coffee Bến Nghé",
    submitted_at: iso(NOW_MS - 5 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 9 * DAY_MS),
    sale_start_at: iso(NOW_MS + 2 * DAY_MS),
    status: "NEW_SUBMITTED",
    assignee: null,
    total_capacity: 60,
    min_price: 450000,
    max_price: 900000,
    session_count: 2,
  },

  // 12-18: CHANGE_SUBMITTED (Thay đổi quan trọng chờ duyệt)
  {
    id: "6712a112b2c3d4e5f6000012",
    event_name: "Ha Noi Rock City Vol.12 - Tăng Suất & Mở Rộng Vé",
    organizer_id: "org-011",
    organizer_name: "Công ty CP Giải Trí Hà Nội",
    review_type: "IMPORTANT_CHANGE",
    category_id: "cat-am-nhac",
    category_slug: "am-nhac",
    category_name: "Âm nhạc",
    city_code: "HN",
    city_name: "Hà Nội",
    venue_name: "Cung Thể thao Quần Ngựa",
    submitted_at: iso(NOW_MS - 5 * HOUR_MS),
    nearest_performance_at: iso(NOW_MS + 6 * DAY_MS),
    sale_start_at: null,
    status: "CHANGE_SUBMITTED",
    assignee: null,
    total_capacity: 6500,
    min_price: 400000,
    max_price: 1500000,
    session_count: 2,
    change_summary: "Bổ sung thêm 1 suất diễn tối Chủ Nhật và tăng hạng vé VIP thêm 300 vé.",
  },
  {
    id: "6712a113b2c3d4e5f6000013",
    event_name: "Danang Symphony Concert: Giao Hưởng Bốn Mùa",
    organizer_id: "org-005",
    organizer_name: "Ariyana Events Đà Nẵng",
    review_type: "IMPORTANT_CHANGE",
    category_id: "cat-am-nhac",
    category_slug: "am-nhac",
    category_name: "Âm nhạc",
    city_code: "DN",
    city_name: "Đà Nẵng",
    venue_name: "Nhà hát Trưng Vương Đà Nẵng",
    submitted_at: iso(NOW_MS - 10 * HOUR_MS),
    nearest_performance_at: iso(NOW_MS + 8 * DAY_MS),
    sale_start_at: null,
    status: "CHANGE_SUBMITTED",
    assignee: MOCK_CURRENT_ADMIN,
    total_capacity: 1200,
    min_price: 350000,
    max_price: 1800000,
    session_count: 1,
    change_summary: "Đổi địa điểm từ Trung tâm Hội nghị Ariyana sang Nhà hát Trưng Vương.",
  },
  {
    id: "6712a114b2c3d4e5f6000014",
    event_name: "Hòa Nhạc Cổ Điển: Đêm Nhạc Mozart Dưới Trăng",
    organizer_id: "org-012",
    organizer_name: "Công ty TNHH Một Thành viên Hồ Gươm Show",
    review_type: "IMPORTANT_CHANGE",
    category_id: "cat-am-nhac",
    category_slug: "am-nhac",
    category_name: "Âm nhạc",
    city_code: "HN",
    city_name: "Hà Nội",
    venue_name: "Nhà hát Hồ Gươm",
    submitted_at: iso(NOW_MS - 16 * HOUR_MS),
    nearest_performance_at: iso(NOW_MS + 11 * DAY_MS),
    sale_start_at: null,
    status: "CHANGE_SUBMITTED",
    assignee: null,
    total_capacity: 900,
    min_price: 600000,
    max_price: 2800000,
    session_count: 2,
    change_summary: "Cập nhật chính sách hoàn hủy từ Không hoàn sang Hoàn 70% trước 7 ngày.",
  },
  {
    id: "6712a115b2c3d4e5f6000015",
    event_name: "Giải Cầu Lông Quốc Tế TP.HCM Open 2026",
    organizer_id: "org-007",
    organizer_name: "Công ty TNHH Sự Kiện Phương Nam",
    review_type: "IMPORTANT_CHANGE",
    category_id: "cat-the-thao",
    category_slug: "the-thao",
    category_name: "Thể thao",
    city_code: "HCM",
    city_name: "TP. Hồ Chí Minh",
    venue_name: "Nhà thi đấu Nguyễn Du",
    submitted_at: iso(NOW_MS - 1.2 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 14 * DAY_MS),
    sale_start_at: null,
    status: "CHANGE_SUBMITTED",
    assignee: OTHER_ADMIN,
    total_capacity: 2500,
    min_price: 150000,
    max_price: 500000,
    session_count: 6,
    change_summary: "Điều chỉnh lịch thi đấu vòng chung kết sớm hơn 2 giờ.",
  },
  {
    id: "6712a116b2c3d4e5f6000016",
    event_name: "Standup Comedy: Sài Gòn Tếu Live Tour Đà Nẵng",
    organizer_id: "org-008",
    organizer_name: "Ticketbox Media JSC",
    review_type: "IMPORTANT_CHANGE",
    category_id: "cat-hai-kich",
    category_slug: "hai-kich",
    category_name: "Hài kịch",
    city_code: "DN",
    city_name: "Đà Nẵng",
    venue_name: "Nhà hát Tuồng Nguyễn Hiển Dĩnh",
    submitted_at: iso(NOW_MS - 2.1 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 16 * DAY_MS),
    sale_start_at: null,
    status: "CHANGE_SUBMITTED",
    assignee: null,
    total_capacity: 500,
    min_price: 300000,
    max_price: 700000,
    session_count: 2,
    change_summary: "Tăng giá vé Early Bird thêm 15% do kết thúc giai đoạn ưu đãi sớm.",
  },
  {
    id: "6712a117b2c3d4e5f6000017",
    event_name: "Triển Lãm Công Nghệ Bán Dẫn Quốc Tế SEMI-VN 2026",
    organizer_id: "org-001",
    organizer_name: "Công ty TNHH Âm Nhạc Việt",
    review_type: "IMPORTANT_CHANGE",
    category_id: "cat-trien-lam",
    category_slug: "trien-lam",
    category_name: "Triển lãm",
    city_code: "HN",
    city_name: "Hà Nội",
    venue_name: "Trung tâm Hội chợ Triển lãm Quốc tế I.C.E",
    submitted_at: iso(NOW_MS - 2.8 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 22 * DAY_MS),
    sale_start_at: null,
    status: "CHANGE_SUBMITTED",
    assignee: THIRD_ADMIN,
    total_capacity: 5000,
    min_price: 0,
    max_price: 2500000,
    session_count: 3,
    change_summary: "Đổi tên sự kiện để phù hợp với thông báo của Bộ Thông tin & Truyền thông.",
  },
  {
    id: "6712a118b2c3d4e5f6000018",
    event_name: "Lễ Hội Áo Dài Di Sản Tây Đô Cần Thơ",
    organizer_id: "org-004",
    organizer_name: "Công ty CP Thể thao Marathon Cửu Long",
    review_type: "IMPORTANT_CHANGE",
    category_id: "cat-le-hoi",
    category_slug: "le-hoi",
    category_name: "Lễ hội",
    city_code: "CT",
    city_name: "Cần Thơ",
    venue_name: "Công viên Lưu Hữu Phước",
    submitted_at: iso(NOW_MS - 3.5 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 28 * DAY_MS),
    sale_start_at: null,
    status: "CHANGE_SUBMITTED",
    assignee: null,
    total_capacity: 4000,
    min_price: 100000,
    max_price: 450000,
    session_count: 2,
    change_summary: "Hủy 1 suất diễn ngày thứ Bảy vì trùng sự kiện nghi lễ cấp tỉnh.",
  },

  // 19-26: APPROVED (Đã duyệt)
  {
    id: "6712a119b2c3d4e5f6000019",
    event_name: "Liveshow Mỹ Tâm - Tri Âm Mùa Hè 2026",
    organizer_id: "org-001",
    organizer_name: "Công ty TNHH Âm Nhạc Việt",
    review_type: "NEW_EVENT",
    category_id: "cat-am-nhac",
    category_slug: "am-nhac",
    category_name: "Âm nhạc",
    city_code: "HCM",
    city_name: "TP. Hồ Chí Minh",
    venue_name: "Sân vận động Quốc gia Mỹ Đình",
    submitted_at: iso(NOW_MS - 7 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 30 * DAY_MS),
    sale_start_at: iso(NOW_MS - 5 * DAY_MS),
    status: "APPROVED",
    assignee: MOCK_CURRENT_ADMIN,
    total_capacity: 35000,
    min_price: 600000,
    max_price: 5000000,
    session_count: 1,
  },
  {
    id: "6712a120b2c3d4e5f6000020",
    event_name: "Kịch Múa Đương Đại: Sen Tịnh Châu",
    organizer_id: "org-003",
    organizer_name: "Công ty TNHH Kịch nói Tuổi Trẻ Sài Gòn",
    review_type: "NEW_EVENT",
    category_id: "cat-san-khau",
    category_slug: "san-khau",
    category_name: "Sân khấu",
    city_code: "HN",
    city_name: "Hà Nội",
    venue_name: "Nhà hát Lớn Hà Nội",
    submitted_at: iso(NOW_MS - 8 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 24 * DAY_MS),
    sale_start_at: iso(NOW_MS - 6 * DAY_MS),
    status: "APPROVED",
    assignee: OTHER_ADMIN,
    total_capacity: 850,
    min_price: 400000,
    max_price: 1500000,
    session_count: 2,
  },
  {
    id: "6712a121b2c3d4e5f6000021",
    event_name: "Giải Vô Địch Boxing Chuyên Nghiệp WBO Châu Á",
    organizer_id: "org-007",
    organizer_name: "Công ty TNHH Sự Kiện Phương Nam",
    review_type: "NEW_EVENT",
    category_id: "cat-the-thao",
    category_slug: "the-thao",
    category_name: "Thể thao",
    city_code: "HCM",
    city_name: "TP. Hồ Chí Minh",
    venue_name: "The Grand Ho Tram Strip",
    submitted_at: iso(NOW_MS - 9 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 18 * DAY_MS),
    sale_start_at: iso(NOW_MS - 7 * DAY_MS),
    status: "APPROVED",
    assignee: THIRD_ADMIN,
    total_capacity: 2000,
    min_price: 800000,
    max_price: 4000000,
    session_count: 1,
  },
  {
    id: "6712a122b2c3d4e5f6000022",
    event_name: "Hội Thảo Quốc Tế AI & Tương Lai Việc Làm 2026",
    organizer_id: "org-005",
    organizer_name: "Ariyana Events Đà Nẵng",
    review_type: "IMPORTANT_CHANGE",
    category_id: "cat-hoi-thao",
    category_slug: "hoi-thao",
    category_name: "Hội thảo",
    city_code: "DN",
    city_name: "Đà Nẵng",
    venue_name: "Ariyana Convention Centre",
    submitted_at: iso(NOW_MS - 10 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 15 * DAY_MS),
    sale_start_at: iso(NOW_MS - 8 * DAY_MS),
    status: "APPROVED",
    assignee: MOCK_CURRENT_ADMIN,
    total_capacity: 1000,
    min_price: 1200000,
    max_price: 4500000,
    session_count: 2,
    change_summary: "Đã duyệt cập nhật dàn diễn giả chính và thêm phiên thảo luận roundtable.",
  },
  {
    id: "6712a123b2c3d4e5f6000023",
    event_name: "Chợ Phiên Cuối Tuần Sài Gòn Flea Market",
    organizer_id: "org-007",
    organizer_name: "Công ty TNHH Sự Kiện Phương Nam",
    review_type: "NEW_EVENT",
    category_id: "cat-le-hoi",
    category_slug: "le-hoi",
    category_name: "Lễ hội",
    city_code: "HCM",
    city_name: "TP. Hồ Chí Minh",
    venue_name: "Boomerang Bistro Saigon, Phú Mỹ Hưng",
    submitted_at: iso(NOW_MS - 12 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 5 * DAY_MS),
    sale_start_at: iso(NOW_MS - 10 * DAY_MS),
    status: "APPROVED",
    assignee: OTHER_ADMIN,
    total_capacity: 4000,
    min_price: 50000,
    max_price: 100000,
    session_count: 2,
  },
  {
    id: "6712a124b2c3d4e5f6000024",
    event_name: "Hài Độc Thoại: Kể Chuyện Đời với Uy Lê & Phương Nam",
    organizer_id: "org-008",
    organizer_name: "Ticketbox Media JSC",
    review_type: "NEW_EVENT",
    category_id: "cat-hai-kich",
    category_slug: "hai-kich",
    category_name: "Hài kịch",
    city_code: "HCM",
    city_name: "TP. Hồ Chí Minh",
    venue_name: "Nhà hát Thanh Niên",
    submitted_at: iso(NOW_MS - 14 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 12 * DAY_MS),
    sale_start_at: iso(NOW_MS - 11 * DAY_MS),
    status: "APPROVED",
    assignee: MOCK_CURRENT_ADMIN,
    total_capacity: 600,
    min_price: 250000,
    max_price: 650000,
    session_count: 3,
  },
  {
    id: "6712a125b2c3d4e5f6000025",
    event_name: "Đêm Nhạc Jazz Sông Hàn: Sunset by the River",
    organizer_id: "org-005",
    organizer_name: "Ariyana Events Đà Nẵng",
    review_type: "IMPORTANT_CHANGE",
    category_id: "cat-am-nhac",
    category_slug: "am-nhac",
    category_name: "Âm nhạc",
    city_code: "DN",
    city_name: "Đà Nẵng",
    venue_name: "Bến du thuyền DHC Marina",
    submitted_at: iso(NOW_MS - 15 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 21 * DAY_MS),
    sale_start_at: iso(NOW_MS - 12 * DAY_MS),
    status: "APPROVED",
    assignee: THIRD_ADMIN,
    total_capacity: 400,
    min_price: 450000,
    max_price: 1200000,
    session_count: 4,
    change_summary: "Đã duyệt cập nhật sơ đồ bàn tiệc kèm đồ uống.",
  },
  {
    id: "6712a126b2c3d4e5f6000026",
    event_name: "Giải Bóng Đá Giao Hữu Cựu Tuyển Thủ Cần Thơ",
    organizer_id: "org-004",
    organizer_name: "Công ty CP Thể thao Marathon Cửu Long",
    review_type: "NEW_EVENT",
    category_id: "cat-the-thao",
    category_slug: "the-thao",
    category_name: "Thể thao",
    city_code: "CT",
    city_name: "Cần Thơ",
    venue_name: "Sân vận động Cần Thơ",
    submitted_at: iso(NOW_MS - 18 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 10 * DAY_MS),
    sale_start_at: iso(NOW_MS - 15 * DAY_MS),
    status: "APPROVED",
    assignee: OTHER_ADMIN,
    total_capacity: 12000,
    min_price: 80000,
    max_price: 300000,
    session_count: 1,
  },

  // 27-31: REJECTED (Từ chối)
  {
    id: "6712a127b2c3d4e5f6000027",
    event_name: "Đại Nhạc Hội EDM Sóng Nước Bí Ẩn 2026",
    organizer_id: "org-007",
    organizer_name: "Công ty TNHH Sự Kiện Phương Nam",
    review_type: "NEW_EVENT",
    category_id: "cat-am-nhac",
    category_slug: "am-nhac",
    category_name: "Âm nhạc",
    city_code: "HCM",
    city_name: "TP. Hồ Chí Minh",
    venue_name: "Khu đất trống Thủ Thiêm",
    submitted_at: iso(NOW_MS - 6 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 20 * DAY_MS),
    sale_start_at: null,
    status: "REJECTED",
    assignee: MOCK_CURRENT_ADMIN,
    total_capacity: 20000,
    min_price: 550000,
    max_price: 3500000,
    session_count: 1,
    change_summary: "Từ chối do địa điểm tổ chức chưa có giấy phép PCCC và an ninh trật tự.",
  },
  {
    id: "6712a128b2c3d4e5f6000028",
    event_name: "Hội Thảo Đầu Tư Tiền Số & Forex Lợi Nhuận Khủng",
    organizer_id: "org-011",
    organizer_name: "Công ty CP Giải Trí Hà Nội",
    review_type: "NEW_EVENT",
    category_id: "cat-hoi-thao",
    category_slug: "hoi-thao",
    category_name: "Hội thảo",
    city_code: "HN",
    city_name: "Hà Nội",
    venue_name: "Khách sạn 5 sao Grand Plaza",
    submitted_at: iso(NOW_MS - 7 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 25 * DAY_MS),
    sale_start_at: null,
    status: "REJECTED",
    assignee: OTHER_ADMIN,
    total_capacity: 800,
    min_price: 1000000,
    max_price: 5000000,
    session_count: 1,
    change_summary: "Nội dung vi phạm chính sách nền tảng về quảng bá tài chính rủi ro cao.",
  },
  {
    id: "6712a129b2c3d4e5f6000029",
    event_name: "Liveshow Ca Múa Nhạc Cung Đình Huế Tại Đà Nẵng",
    organizer_id: "org-005",
    organizer_name: "Ariyana Events Đà Nẵng",
    review_type: "IMPORTANT_CHANGE",
    category_id: "cat-am-nhac",
    category_slug: "am-nhac",
    category_name: "Âm nhạc",
    city_code: "DN",
    city_name: "Đà Nẵng",
    venue_name: "Nhà thi đấu Tiên Sơn",
    submitted_at: iso(NOW_MS - 8 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 14 * DAY_MS),
    sale_start_at: null,
    status: "REJECTED",
    assignee: THIRD_ADMIN,
    total_capacity: 5000,
    min_price: 300000,
    max_price: 1500000,
    session_count: 1,
    change_summary: "Đề xuất tăng giá vé quá 50% sau khi đã bán trên 500 vé.",
  },
  {
    id: "6712a130b2c3d4e5f6000030",
    event_name: "Đêm Nhạc Rap Underground Không Giới Hạn Tuổi",
    organizer_id: "org-002",
    organizer_name: "Sân Khấu Kịch Bình Minh",
    review_type: "NEW_EVENT",
    category_id: "cat-am-nhac",
    category_slug: "am-nhac",
    category_name: "Âm nhạc",
    city_code: "HN",
    city_name: "Hà Nội",
    venue_name: "Bar 1900 Le Théâtre",
    submitted_at: iso(NOW_MS - 10 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 18 * DAY_MS),
    sale_start_at: null,
    status: "REJECTED",
    assignee: MOCK_CURRENT_ADMIN,
    total_capacity: 700,
    min_price: 350000,
    max_price: 800000,
    session_count: 1,
    change_summary: "Từ chối do lời bài hát chưa được cấp phép biểu diễn và không dán nhãn độ tuổi phù hợp.",
  },
  {
    id: "6712a131b2c3d4e5f6000031",
    event_name: "Giải Bơi Lội Vượt Sông Hậu 2026",
    organizer_id: "org-004",
    organizer_name: "Công ty CP Thể thao Marathon Cửu Long",
    review_type: "NEW_EVENT",
    category_id: "cat-the-thao",
    category_slug: "the-thao",
    category_name: "Thể thao",
    city_code: "CT",
    city_name: "Cần Thơ",
    venue_name: "Bến phà Cần Thơ cũ",
    submitted_at: iso(NOW_MS - 12 * DAY_MS),
    nearest_performance_at: iso(NOW_MS + 22 * DAY_MS),
    sale_start_at: null,
    status: "REJECTED",
    assignee: OTHER_ADMIN,
    total_capacity: 500,
    min_price: 200000,
    max_price: 500000,
    session_count: 1,
    change_summary: "Phương án cứu hộ và cấp phép đường sông chưa được Cảng vụ Đường thủy nội địa thông qua.",
  },
];

let eventReviewsStore: EventReviewRowDto[] = [...INITIAL_EVENT_REVIEWS];

/** Resets the event reviews mock state back to initial entries. */
export function resetMockEventReviews(): void {
  eventReviewsStore = [...INITIAL_EVENT_REVIEWS];
}

function compareEvents(
  a: EventReviewRowDto,
  b: EventReviewRowDto,
  key: EventReviewSortKey,
  direction: "asc" | "desc",
): number {
  const dir = direction === "asc" ? 1 : -1;
  switch (key) {
    case "nearestPerformanceAt": {
      const aTime = new Date(a.nearest_performance_at).getTime();
      const bTime = new Date(b.nearest_performance_at).getTime();
      return (aTime - bTime) * dir;
    }
    case "submittedAt": {
      const aTime = new Date(a.submitted_at).getTime();
      const bTime = new Date(b.submitted_at).getTime();
      return (aTime - bTime) * dir;
    }
    case "eventName":
      return a.event_name.localeCompare(b.event_name, "vi") * dir;
    case "organizerName":
      return a.organizer_name.localeCompare(b.organizer_name, "vi") * dir;
  }
}

/** Lists one page of event reviews matching the query, with accurate badge counts. */
export function mockListEventReviews(
  query: EventReviewListQuery,
): ApiResponse<EventReviewRowDto[], EventReviewListMeta> {
  assertMockSession();

  // Compute status counts for tabs across all events
  const counts_by_status: Record<EventReviewStatus, number> = {
    NEW_SUBMITTED: 0,
    CHANGE_SUBMITTED: 0,
    APPROVED: 0,
    REJECTED: 0,
  };
  for (const item of eventReviewsStore) {
    counts_by_status[item.status]++;
  }

  // Filter items
  const filtered = eventReviewsStore.filter((item) => {
    if (item.status !== query.status) return false;

    if (query.keyword) {
      const matchName = matchesSearchTerm(item.event_name, query.keyword);
      const matchId = matchesSearchTerm(item.id, query.keyword);
      if (!matchName && !matchId) return false;
    }

    if (query.organizer) {
      if (!matchesSearchTerm(item.organizer_name, query.organizer)) return false;
    }

    if (query.category) {
      if (item.category_slug !== query.category && item.category_id !== query.category) return false;
    }

    if (query.city) {
      if (item.city_code !== query.city) return false;
    }

    if (query.fromDate) {
      const fromTime = new Date(query.fromDate).getTime();
      const itemTime = new Date(item.submitted_at).getTime();
      if (itemTime < fromTime) return false;
    }

    if (query.toDate) {
      // End of selected day
      const toTime = new Date(query.toDate).getTime() + 24 * HOUR_MS - 1;
      const itemTime = new Date(item.submitted_at).getTime();
      if (itemTime > toTime) return false;
    }

    if (query.assignee && query.assignee !== "all") {
      if (query.assignee === "mine") {
        if (item.assignee?.account_id !== MOCK_CURRENT_ADMIN.account_id) return false;
      } else if (query.assignee === "others") {
        if (item.assignee === null || item.assignee.account_id === MOCK_CURRENT_ADMIN.account_id) return false;
      } else if (query.assignee === "unassigned") {
        if (item.assignee !== null) return false;
      }
    }

    return true;
  });

  // Sort
  filtered.sort((a, b) => compareEvents(a, b, query.sort, query.direction));

  const total = filtered.length;
  const page = Math.max(1, query.page);
  const pageSize = Math.max(1, query.pageSize);
  const start = (page - 1) * pageSize;
  const pageRows = filtered.slice(start, start + pageSize);
  const has_next = start + pageSize < total;

  return {
    data: pageRows,
    meta: {
      total,
      page,
      page_size: pageSize,
      has_next,
      counts_by_status,
    },
  };
}

/** Reads a single event review row by ID. */
export function mockGetEventReview(id: string): ApiResponse<EventReviewRowDto | null> {
  assertMockSession();
  const row = eventReviewsStore.find((item) => item.id === id) ?? null;
  return { data: row, meta: {} };
}

/** Handles review decisions (claim, release, approve, reject). */
export function mockDecideEventReview(id: string, decision: ApplicationDecision): ApiResponse<null> {
  assertMockSession();
  const target = eventReviewsStore.find((item) => item.id === id);
  if (!target) {
    throw new Error(`Event review ${id} not found.`);
  }

  if (decision.kind === "claim") {
    target.assignee = MOCK_CURRENT_ADMIN;
    appendMockAuditEntry(id, "CLAIM", "Admin nhận xử lý sự kiện");
  } else if (decision.kind === "release") {
    target.assignee = null;
    appendMockAuditEntry(id, "RELEASE", "Admin trả sự kiện về hàng đợi");
  } else if (decision.kind === "approve") {
    target.status = "APPROVED";
    target.assignee = MOCK_CURRENT_ADMIN;
    appendMockAuditEntry(id, "APPROVE", "Duyệt sự kiện");
  } else if (decision.kind === "reject") {
    target.status = "REJECTED";
    target.assignee = MOCK_CURRENT_ADMIN;
    appendMockAuditEntry(id, "REJECT", decision.note ?? "Từ chối sự kiện");
  }

  return { data: null, meta: {} };
}
