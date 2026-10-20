import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import type { AccountDto } from "@/types/account";
import { readMockSessionCookie } from "./mock-utils";

/**
 * Mock session cookie values. Set one in the browser console to try each case, e.g.
 * `document.cookie = "tickeasy_session=mock-active; path=/"`.
 */
export const MOCK_SESSION_VALUES = {
  active: "mock-active",
  expired: "mock-expired",
  revoked: "mock-revoked",
  locked: "mock-locked",
} as const;

const MOCK_ACCOUNT: AccountDto = {
  id: "7b0f5c1e-3a52-4c1f-9a7e-2f0d6c8b4a11",
  email: "nguyen.van.an@example.com",
  display_name: "Nguyễn Văn An",
  full_name: "Nguyễn Văn An",
  phone: "0901234567",
  avatar_url: null,
  status: "ACTIVE",
};

const ERROR_BY_COOKIE: Record<string, ApiError> = {
  [MOCK_SESSION_VALUES.expired]: new ApiError(
    API_ERROR_CODES.sessionExpired,
    "Session expired",
    401,
  ),
  [MOCK_SESSION_VALUES.revoked]: new ApiError(
    API_ERROR_CODES.sessionRevoked,
    "Session revoked after password change",
    401,
  ),
  [MOCK_SESSION_VALUES.locked]: new ApiError(
    API_ERROR_CODES.accountLocked,
    "Account locked by platform admin",
    403,
  ),
};

/**
 * Throws the gateway error a mock call would get for the current mock session cookie.
 * @throws ApiError `AUTH_UNAUTHENTICATED` without a cookie, or the session-ended error it encodes
 */
export function assertMockSession(): void {
  const cookie = readMockSessionCookie();
  if (!cookie) {
    throw new ApiError(API_ERROR_CODES.unauthenticated, "No session", 401);
  }
  const error = ERROR_BY_COOKIE[cookie];
  if (error) throw error;
}

/** Profile edits made in mock mode, kept per tab so a reload shows them. */
const PROFILE_STORAGE_KEY = "tickeasy_mock_profile";

type ProfilePatch = Partial<Pick<AccountDto, "display_name" | "full_name" | "phone" | "avatar_url" | "email">>;

/** Account selected by mock sign-in; absent for the legacy dev-page session shortcut. */
export const MOCK_SESSION_ACCOUNT_KEY = "tickeasy_mock_session_account";

function readSessionAccount(): AccountDto {
  const stored = sessionStorage.getItem(MOCK_SESSION_ACCOUNT_KEY);
  return stored ? JSON.parse(stored) as AccountDto : MOCK_ACCOUNT;
}

function readProfilePatch(): ProfilePatch {
  if (typeof sessionStorage === "undefined") return {};
  try {
    return JSON.parse(sessionStorage.getItem(`${PROFILE_STORAGE_KEY}:${readSessionAccount().id}`) ?? "{}") as ProfilePatch;
  } catch {
    // A hand-edited value only resets the mock profile edits.
    return {};
  }
}

/** Mock of `GET /api/v1/accounts/me`. */
export function mockGetCurrentAccount(): ApiResponse<AccountDto> {
  assertMockSession();
  return { data: { ...readSessionAccount(), ...readProfilePatch() }, meta: {} };
}

/** Mock profile patch, isolated by account ID so signed-in buyers never share edits. */
export function mockUpdateCurrentAccount(patch: ProfilePatch): ApiResponse<AccountDto> {
  assertMockSession();
  sessionStorage.setItem(`${PROFILE_STORAGE_KEY}:${readSessionAccount().id}`, JSON.stringify({ ...readProfilePatch(), ...patch }));
  return mockGetCurrentAccount();
}
