import { ADMIN_SEARCH_LIMIT_PER_TYPE } from "@/config/admin";
import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import { matchesSearchTerm } from "@/lib/admin/search-match";
import type {
  AdminSearchDto,
  AdminSearchEventDto,
  AdminSearchOrderDto,
  AdminSearchOrganizationDto,
  AdminSearchUserDto,
  PlatformStaffDto,
  QueueCountsDto,
} from "@/types/admin";
import { readMockCookie } from "./mock-utils";
import { assertMockSession } from "./session.mock";

/**
 * Platform admin mocks. The signed-in mock account is a platform admin only when this cookie is
 * `admin`; any other value (or none) answers 403 so the admin area shows its 403 page. Switch it
 * on the dev page `/dev/mock`, or from the browser console and then reload:
 *
 *   document.cookie = "tickeasy_mock_platform_role=admin; path=/"
 *
 * `tickeasy_mock_admin_failure` makes one admin call fail with a server error: `counts` (sidebar
 * pending counts) or `search` (global search); `page` makes the "Việc cần xử lý" page throw while
 * rendering, to try the admin error page.
 */
export const MOCK_PLATFORM_ROLE_COOKIE = "tickeasy_mock_platform_role";
export const MOCK_ADMIN_FAILURE_COOKIE = "tickeasy_mock_admin_failure";

export type MockAdminFailure = "counts" | "search" | "page";

const MOCK_STAFF: PlatformStaffDto = {
  account_id: "2c8e4b17-9f3a-4d6e-b1c5-7a0d3e9f6b42",
  email: "thao.le@tickeasy.vn",
  display_name: "Lê Hoàng Phương Thảo",
  full_name: "Lê Hoàng Phương Thảo",
  role_code: "PLATFORM_ADMIN",
  assigned_at: "2026-03-02T02:00:00Z",
};

const QUEUE_COUNTS: QueueCountsDto = {
  organizer_applications: { pending: 12, overdue: 3 },
  legal_changes: { pending: 4, overdue: 0 },
  event_reviews: { pending: 9, overdue: 1 },
};

const USERS: AdminSearchUserDto[] = [
  {
    id: "5d1f8a2c-6b3e-4c9d-a7f0-2e4b6c8d1a35",
    email: "bao.pham.1994@gmail.com",
    display_name: "Phạm Quốc Bảo",
    full_name: "Phạm Quốc Bảo",
    status: "ACTIVE",
  },
  {
    id: "8e2a6c4f-1d7b-4a3e-9c5f-6b0d2e8a4c17",
    email: "ngochan.trinh@outlook.com",
    display_name: "Ngọc Hân",
    full_name: "Trịnh Thị Ngọc Hân",
    status: "ACTIVE",
  },
  {
    id: "b4c7e1a9-3f5d-4e2b-8a6c-0d9f7e3b5a21",
    email: "khoa.do@sankhauviet.vn",
    display_name: null,
    full_name: "Đỗ Minh Khoa",
    status: "ACTIVE",
  },
  {
    id: "f9a3d5b7-2c8e-4f1a-b6d4-3e7c9a1f5b08",
    email: "tung.vo.dn@gmail.com",
    display_name: "Võ Thanh Tùng",
    full_name: "Võ Thanh Tùng",
    status: "INACTIVE",
  },
  {
    id: "1b6d9f3a-5e7c-4b2d-a8f1-9c3e5b7d1f64",
    email: "linh.hoang@ariyana-events.vn",
    display_name: "Hoàng Gia Linh",
    full_name: "Hoàng Gia Linh",
    status: "ACTIVE",
  },
  {
    id: "7c3e5a1d-9b2f-4d8c-b0e6-4a2f8c6e0d93",
    email: "an.nguyen.bt@yahoo.com",
    display_name: null,
    full_name: null,
    status: "ACTIVE",
  },
];

const ORGANIZATIONS: AdminSearchOrganizationDto[] = [
  {
    id: "0f3c9a52-6d1e-4b7a-9c2f-5e8d1a4b7c30",
    legal_name: "Công ty TNHH Truyền thông và Giải trí Sân Khấu Việt",
    display_name: "Sân Khấu Việt",
    tax_code: "0316284759",
  },
  {
    id: "3a7e1c5b-8d2f-4a6e-b9c3-1f5d7b3e9a26",
    legal_name: "Công ty Cổ phần Sự kiện Ariyana Đà Nẵng",
    display_name: "Ariyana Events",
    tax_code: "0401987234",
  },
  {
    id: "6d2b8f4a-1c7e-4d3b-a5f9-8e0c2a6d4b71",
    legal_name: "Hộ kinh doanh Phòng trà Bến Thành",
    display_name: "Phòng trà Bến Thành",
    tax_code: "8034567129",
  },
  {
    id: "9e5c1a7d-4b8f-4e2c-b3a6-0d7f9c5e1b48",
    legal_name: "Trần Minh Nhật",
    display_name: "Nhật Acoustic",
    tax_code: null,
  },
  {
    id: "c1f7d3b9-6a2e-4c8f-a4d1-5b9e3c7a1f02",
    legal_name:
      "Công ty Trách nhiệm Hữu hạn Một Thành viên Dịch vụ Tổ chức Biểu diễn Nghệ thuật và Hội nghị Quốc tế Hồ Gươm",
    display_name: "Hồ Gươm Live",
    tax_code: "0109876543",
  },
];

const EVENTS: AdminSearchEventDto[] = [
  {
    id: "6711b2e0d3c2b4e5f6070101",
    name: {
      vi: "Đêm nhạc Trịnh Công Sơn - Hát cho quê hương Việt Nam",
      en: "Trinh Cong Son night - Songs for Vietnam",
    },
    organization_name: "Sân Khấu Việt",
  },
  {
    id: "6711b2e0d3c2b4e5f6070102",
    name: {
      vi: "Hội thảo chuyển đổi số miền Trung",
      en: "Central Vietnam digital transformation forum",
    },
    organization_name: "Ariyana Events",
  },
  {
    id: "6711b2e0d3c2b4e5f6070103",
    name: { vi: "Đêm nhạc acoustic mùa đông", en: "Winter acoustic night" },
    organization_name: "Nhật Acoustic",
  },
  {
    id: "6711b2e0d3c2b4e5f6070204",
    name: {
      vi: "Liveshow kỷ niệm 20 năm ca hát - Những khúc tình ca còn mãi với thời gian và khán giả Thủ đô",
      en: "20th anniversary liveshow - Love songs that stay with time and the Hanoi audience",
    },
    organization_name: "Hồ Gươm Live",
  },
  {
    id: "6711b2e0d3c2b4e5f6070205",
    name: {
      vi: "Phòng trà cuối tuần: Những bản tình ca bất hủ",
      en: "Weekend lounge: Timeless love songs",
    },
    organization_name: "Phòng trà Bến Thành",
  },
];

const ORDERS: AdminSearchOrderDto[] = [
  {
    id: "3f6b2c1a-8d4e-4f7a-b9c2-1e5d7a3f9b20",
    buyer_account_id: "5d1f8a2c-6b3e-4c9d-a7f0-2e4b6c8d1a35",
    contact_email: "bao.pham.1994@gmail.com",
    event_name: EVENTS[0].name,
  },
  {
    id: "9a1e7c43-2b6d-4e8f-a0c5-7d3b1f6e2a94",
    buyer_account_id: "8e2a6c4f-1d7b-4a3e-9c5f-6b0d2e8a4c17",
    contact_email: "ngochan.trinh@outlook.com",
    event_name: EVENTS[4].name,
  },
  {
    id: "c25d8e1f-7a3b-49c6-8e2d-4b1a9f0c6d37",
    buyer_account_id: "7c3e5a1d-9b2f-4d8c-b0e6-4a2f8c6e0d93",
    contact_email: null,
    event_name: EVENTS[3].name,
  },
];

/** Failure mode set on the dev page `/dev/mock`; null when none. */
export function readMockAdminFailure(): MockAdminFailure | null {
  const value = readMockCookie(MOCK_ADMIN_FAILURE_COOKIE);
  return value === "counts" || value === "search" || value === "page" ? value : null;
}

function failWithServerError(): never {
  throw new ApiError("ADMIN_INTERNAL_ERROR", "Mock server error", 500);
}

/** Same checks as the gateway: a valid session, then the platform admin role. */
function assertMockPlatformAdmin(): void {
  assertMockSession();
  if (readMockCookie(MOCK_PLATFORM_ROLE_COOKIE) !== "admin") {
    throw new ApiError(
      API_ERROR_CODES.platformStaffRequired,
      "Account has no platform role",
      403,
    );
  }
}

/** Mock of `GET /api/v1/platform-staff/me`. */
export function mockGetCurrentPlatformStaff(): ApiResponse<PlatformStaffDto> {
  assertMockPlatformAdmin();
  return { data: MOCK_STAFF, meta: {} };
}

/** Mock of `GET /api/v1/admin/queue-counts`. */
export function mockGetQueueCounts(): ApiResponse<QueueCountsDto> {
  assertMockPlatformAdmin();
  if (readMockAdminFailure() === "counts") failWithServerError();
  return { data: QUEUE_COUNTS, meta: {} };
}

/**
 * Mock of `GET /api/v1/admin/search?q=`: user email or name, organization legal name, display
 * name or tax code, event name (both languages) or code, order code.
 */
export function mockAdminSearch(term: string): ApiResponse<AdminSearchDto> {
  assertMockPlatformAdmin();
  if (readMockAdminFailure() === "search") failWithServerError();
  const matches = (...values: (string | null)[]) =>
    values.some((value) => matchesSearchTerm(value, term));
  const take = <T>(items: T[]) => items.slice(0, ADMIN_SEARCH_LIMIT_PER_TYPE);

  return {
    data: {
      users: take(USERS.filter((user) => matches(user.email, user.display_name, user.full_name))),
      organizations: take(
        ORGANIZATIONS.filter((org) => matches(org.legal_name, org.display_name, org.tax_code)),
      ),
      events: take(EVENTS.filter((event) => matches(event.name.vi, event.name.en, event.id))),
      orders: take(ORDERS.filter((order) => matches(order.id))),
    },
    meta: {},
  };
}
