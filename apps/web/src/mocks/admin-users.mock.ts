import { matchesSearchTerm } from "@/lib/admin/search-match";
import type { ApiResponse } from "@/lib/api/types";
import type { AccountStatus } from "@/types/account";
import type {
  AccountSignInMethod,
  AccountStatusChangeDto,
  AdminActorDto,
  AdminSearchUserDto,
  UserDetailDto,
  UserListMeta,
  UserMembershipDto,
  UserRowDto,
  UserSortKey,
} from "@/types/admin";
import { mockOrganizationMemberships } from "./admin-organizations.mock";
import { appendMockAuditEntry, MOCK_CURRENT_ADMIN, seedMockAuditLog } from "./admin-review.mock";
import { withMockLatency } from "./mock-utils";
import { assertMockSession } from "./session.mock";

const NOW_MS = Date.now();
const DAY_MS = 24 * 3_600_000;
const daysAgo = (days: number) => new Date(NOW_MS - days * DAY_MS).toISOString();

const OTHER_ADMIN: AdminActorDto = { account_id: "a41d7e93-5c2b-4f8a-9e16-3b7c0d5f2a84", name: "Trương Quốc Huy" };

export interface UserListQuery {
  status: AccountStatus;
  keyword?: string;
  sort?: UserSortKey;
  direction?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export interface UserListPayload {
  items: UserRowDto[];
  meta: UserListMeta;
}

/** Stored account; the organization membership is read from the organizations mock. */
interface UserRecord {
  id: string;
  email: string;
  display_name: string | null;
  full_name: string | null;
  phone: string | null;
  sign_in_methods: AccountSignInMethod[];
  is_platform_admin: boolean;
  status: AccountStatus;
  created_at: string;
  terms_accepted_at: string | null;
  order_count: number;
  valid_ticket_count: number;
  status_history: AccountStatusChangeDto[];
}

function account(
  partial: Pick<UserRecord, "id" | "email" | "display_name" | "full_name" | "sign_in_methods"> &
    Partial<UserRecord> & { createdDaysAgo: number },
): UserRecord {
  const { createdDaysAgo, ...rest } = partial;
  return {
    phone: null,
    is_platform_admin: false,
    status: "ACTIVE",
    created_at: daysAgo(createdDaysAgo),
    terms_accepted_at: daysAgo(createdDaysAgo),
    order_count: 0,
    valid_ticket_count: 0,
    status_history: [],
    ...rest,
  };
}

const STANDALONE_ACCOUNTS: UserRecord[] = [
  account({
    id: MOCK_CURRENT_ADMIN.account_id,
    email: "thao.le@tickeasy.vn",
    display_name: "Lê Hoàng Phương Thảo",
    full_name: "Lê Hoàng Phương Thảo",
    sign_in_methods: ["PASSWORD"],
    is_platform_admin: true,
    createdDaysAgo: 600,
    terms_accepted_at: null,
  }),
  account({
    id: OTHER_ADMIN.account_id,
    email: "huy.truong@tickeasy.vn",
    display_name: "Trương Quốc Huy",
    full_name: "Trương Quốc Huy",
    sign_in_methods: ["PASSWORD"],
    is_platform_admin: true,
    createdDaysAgo: 540,
    terms_accepted_at: null,
  }),
  account({
    id: "7b0f5c1e-3a52-4c1f-9a7e-2f0d6c8b4a11",
    email: "nguyen.van.an@example.com",
    display_name: "Nguyễn Văn An",
    full_name: "Nguyễn Văn An",
    phone: "0901234567",
    sign_in_methods: ["PASSWORD"],
    createdDaysAgo: 210,
    order_count: 7,
    valid_ticket_count: 4,
  }),
  account({
    id: "f9a3d5b7-2c8e-4f1a-b6d4-3e7c9a1f5b08",
    email: "tung.vo.dn@gmail.com",
    display_name: "Võ Thanh Tùng",
    full_name: "Võ Thanh Tùng",
    sign_in_methods: ["GOOGLE"],
    createdDaysAgo: 160,
    order_count: 23,
    valid_ticket_count: 38,
    status: "INACTIVE",
    status_history: [
      {
        id: "acc-tung-lock-1",
        action: "LOCK",
        reason: "Gian lận mua vé: dùng 6 thẻ thanh toán khác nhau để vượt giới hạn 4 vé mỗi tài khoản cho 3 sự kiện.",
        occurred_at: daysAgo(12),
        actor: MOCK_CURRENT_ADMIN,
      },
    ],
  }),
  account({
    id: "c4d2a8e6-1b7f-4e3a-9c5d-8f0b2e6a4c19",
    email: "ha.tran.kh@example.com",
    display_name: "Trần Thu Hà",
    full_name: "Trần Thu Hà",
    sign_in_methods: ["PASSWORD"],
    createdDaysAgo: 2,
  }),
  account({
    id: "5e1b9d3f-7a2c-4b8e-a6f0-3d9c1e7b5a24",
    email: "minh.pham.gg@gmail.com",
    display_name: "Phạm Quang Minh",
    full_name: "Phạm Quang Minh",
    sign_in_methods: ["GOOGLE"],
    createdDaysAgo: 75,
    order_count: 2,
    valid_ticket_count: 2,
  }),
  account({
    id: "5d1f8a2c-6b3e-4c9d-a7f0-2e4b6c8d1a35",
    email: "bao.pham.1994@gmail.com",
    display_name: "Phạm Quốc Bảo",
    full_name: "Phạm Quốc Bảo",
    phone: "0987654321",
    sign_in_methods: ["GOOGLE", "PASSWORD"],
    createdDaysAgo: 330,
    order_count: 15,
    valid_ticket_count: 6,
    status_history: [
      {
        id: "acc-bao-lock-1",
        action: "LOCK",
        reason: "Nghi ngờ tài khoản bị chiếm quyền: đăng nhập từ 3 quốc gia trong 1 giờ.",
        occurred_at: daysAgo(90),
        actor: OTHER_ADMIN,
      },
      {
        id: "acc-bao-unlock-1",
        action: "UNLOCK",
        reason: "Chủ tài khoản xác minh qua email hỗ trợ và đã đổi mật khẩu.",
        occurred_at: daysAgo(88),
        actor: OTHER_ADMIN,
      },
    ],
  }),
  account({
    id: "8e2a6c4f-1d7b-4a3e-9c5f-6b0d2e8a4c17",
    email: "ngochan.trinh@outlook.com",
    display_name: "Ngọc Hân",
    full_name: "Trịnh Thị Ngọc Hân",
    sign_in_methods: ["PASSWORD"],
    createdDaysAgo: 45,
    order_count: 1,
    valid_ticket_count: 0,
  }),
  account({
    id: "7c3e5a1d-9b2f-4d8c-b0e6-4a2f8c6e0d93",
    email: "an.nguyen.bt@yahoo.com",
    display_name: null,
    full_name: null,
    sign_in_methods: ["GOOGLE"],
    createdDaysAgo: 20,
  }),
];

/** Members of the organizations mock, so both screens show the same people. */
const MEMBER_ACCOUNTS: UserRecord[] = mockOrganizationMemberships().map(({ member }, index) => {
  const isLockedRepresentative = member.account_id === "org-010-acc-1";
  return account({
    id: member.account_id,
    email: member.email,
    display_name: member.name,
    full_name: member.name,
    sign_in_methods: index % 3 === 0 ? ["GOOGLE", "PASSWORD"] : index % 3 === 1 ? ["PASSWORD"] : ["GOOGLE"],
    createdDaysAgo: Math.round((NOW_MS - new Date(member.joined_at).getTime()) / DAY_MS) + 30 + (index % 5) * 7,
    order_count: (index * 7) % 11,
    valid_ticket_count: (index * 5) % 7,
    status: isLockedRepresentative ? "INACTIVE" : "ACTIVE",
    status_history: isLockedRepresentative
      ? [
          {
            id: "acc-org-010-1-lock-1",
            action: "LOCK",
            reason: "Nghi ngờ gian lận: tạo 14 đơn hoàn vé giả cho sự kiện của chính tổ chức để rút tiền tạm giữ.",
            occurred_at: daysAgo(7),
            actor: OTHER_ADMIN,
          },
        ]
      : [],
  });
});

const usersDb: UserRecord[] = [...STANDALONE_ACCOUNTS, ...MEMBER_ACCOUNTS];

usersDb.forEach((user) => {
  seedMockAuditLog(user.id, [
    {
      id: `${user.id}-created`,
      occurred_at: user.created_at,
      actor: null,
      action: user.sign_in_methods.includes("GOOGLE") ? "Tạo tài khoản bằng Google" : "Tạo tài khoản bằng email",
      note: null,
    },
    ...user.status_history.map((change) => ({
      id: change.id,
      occurred_at: change.occurred_at,
      actor: change.actor,
      action: change.action === "LOCK" ? "Khóa tài khoản" : "Mở khóa tài khoản",
      note: change.reason,
    })),
  ]);
});

function membershipOf(user: UserRecord): UserMembershipDto | null {
  const found = mockOrganizationMemberships().find((item) => item.member.account_id === user.id);
  if (!found) return null;
  return {
    organization_id: found.organization_id,
    organization_name: found.organization_name,
    organization_status: found.organization_status,
    role: found.member.role,
    is_representative: found.member.is_representative,
    joined_at: found.member.joined_at,
    is_active: user.status === "ACTIVE",
  };
}

function toRow(user: UserRecord): UserRowDto {
  return {
    id: user.id,
    email: user.email,
    display_name: user.display_name,
    full_name: user.full_name,
    sign_in_methods: [...user.sign_in_methods],
    membership: membershipOf(user),
    is_platform_admin: user.is_platform_admin,
    status: user.status,
    created_at: user.created_at,
  };
}

function toDetail(user: UserRecord): UserDetailDto {
  return {
    ...toRow(user),
    phone: user.phone,
    terms_accepted_at: user.terms_accepted_at,
    order_count: user.order_count,
    valid_ticket_count: user.valid_ticket_count,
    status_history: [...user.status_history],
  };
}

const nameOf = (row: UserRowDto) => row.display_name ?? row.full_name ?? row.email;

const COMPARATORS: Record<UserSortKey, (a: UserRowDto, b: UserRowDto) => number> = {
  name: (a, b) => nameOf(a).localeCompare(nameOf(b), "vi"),
  createdAt: (a, b) => a.created_at.localeCompare(b.created_at),
};

/** Mock of `GET /api/v1/admin/accounts` (TASK 14.1). */
export function mockListUsers(query: UserListQuery, signal?: AbortSignal): Promise<ApiResponse<UserListPayload>> {
  assertMockSession();
  const keyword = query.keyword?.trim() ?? "";
  const rows = usersDb
    .map(toRow)
    .filter(
      (row) =>
        !keyword ||
        matchesSearchTerm(row.email, keyword) ||
        matchesSearchTerm(row.display_name, keyword) ||
        matchesSearchTerm(row.full_name, keyword),
    );
  const counts: Record<AccountStatus, number> = { ACTIVE: 0, INACTIVE: 0 };
  rows.forEach((row) => {
    counts[row.status] += 1;
  });
  const comparator = COMPARATORS[query.sort ?? "createdAt"];
  const factor = query.direction === "asc" ? 1 : -1;
  const sorted = rows.filter((row) => row.status === query.status).sort((a, b) => comparator(a, b) * factor);
  const pageSize = Math.max(1, query.pageSize ?? 25);
  const page = Math.max(1, query.page ?? 1);
  const items = sorted.slice((page - 1) * pageSize, page * pageSize);
  return withMockLatency(
    () => ({ data: { items, meta: { total: sorted.length, counts_by_status: counts } }, meta: {} }),
    signal,
  );
}

/** Mock of `GET /api/v1/admin/accounts/{id}` (TASK 14.2); null when the id is unknown. */
export function mockGetUser(id: string, signal?: AbortSignal): Promise<ApiResponse<UserDetailDto | null>> {
  assertMockSession();
  const user = usersDb.find((item) => item.id === id);
  return withMockLatency(() => ({ data: user ? toDetail(user) : null, meta: {} }), signal);
}

function findOrThrow(id: string): UserRecord {
  const user = usersDb.find((item) => item.id === id);
  if (!user) throw new Error(`Không tìm thấy tài khoản ${id}.`);
  return user;
}

/**
 * Mock of `POST /api/v1/admin/accounts/{id}/lock` (business rule 2.3): sign-in stops, sessions are
 * revoked, the organization membership is disabled; bought tickets stay valid.
 */
export function mockLockUser(id: string, reason: string): Promise<ApiResponse<UserDetailDto>> {
  assertMockSession();
  return withMockLatency(() => {
    const user = findOrThrow(id);
    if (user.is_platform_admin) throw new Error("Không khóa tài khoản Quản lý nền tảng tại đây.");
    if (user.status === "INACTIVE") throw new Error("Tài khoản đã bị khóa.");
    const text = reason.trim();
    if (!text) throw new Error("Nhập lý do khóa.");
    user.status = "INACTIVE";
    user.status_history = [
      ...user.status_history,
      { id: `${id}-lock-${Date.now()}`, action: "LOCK", reason: text, occurred_at: new Date().toISOString(), actor: MOCK_CURRENT_ADMIN },
    ];
    appendMockAuditEntry(id, "Khóa tài khoản. Thu hồi các phiên đăng nhập", text);
    return { data: toDetail(user), meta: {} };
  }, undefined, 600);
}

/** Mock of `POST /api/v1/admin/accounts/{id}/unlock`. */
export function mockUnlockUser(id: string, reason: string): Promise<ApiResponse<UserDetailDto>> {
  assertMockSession();
  return withMockLatency(() => {
    const user = findOrThrow(id);
    if (user.status === "ACTIVE") throw new Error("Tài khoản đang hoạt động.");
    const text = reason.trim();
    if (!text) throw new Error("Nhập lý do mở khóa.");
    user.status = "ACTIVE";
    user.status_history = [
      ...user.status_history,
      { id: `${id}-unlock-${Date.now()}`, action: "UNLOCK", reason: text, occurred_at: new Date().toISOString(), actor: MOCK_CURRENT_ADMIN },
    ];
    appendMockAuditEntry(id, "Mở khóa tài khoản", text);
    return { data: toDetail(user), meta: {} };
  }, undefined, 600);
}

/** Accounts as global search entries, so a search result opens a real detail page. */
export function mockUserSearchEntries(): AdminSearchUserDto[] {
  return usersDb.map((user) => ({
    id: user.id,
    email: user.email,
    display_name: user.display_name,
    full_name: user.full_name,
    status: user.status,
  }));
}
