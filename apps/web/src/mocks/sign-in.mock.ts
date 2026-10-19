import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import type { ApiResponse } from "@/lib/api/types";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session-cookie";
import type { AccountDto, SignInResultDto } from "@/types/account";
import { MOCK_PLATFORM_ROLE_COOKIE } from "./admin.mock";
import { writeMockCookie } from "./mock-utils";
import { MOCK_SESSION_VALUES } from "./session.mock";

/** Password shared by every mock account, listed on the dev page `/dev/mock`. */
export const MOCK_PASSWORD = "Tickeasy@2026";

interface MockSignInAccount {
  account: AccountDto;
  isPlatformAdmin: boolean;
}

/** Mock accounts accepted by the sign-in mock, keyed by email (lower case). */
export const MOCK_SIGN_IN_ACCOUNTS: Record<string, MockSignInAccount> = {
  "thao.le@tickeasy.vn": {
    isPlatformAdmin: true,
    account: {
      id: "2c8e4b17-9f3a-4d6e-b1c5-7a0d3e9f6b42",
      email: "thao.le@tickeasy.vn",
      display_name: "Lê Hoàng Phương Thảo",
      full_name: "Lê Hoàng Phương Thảo",
      phone: null,
      avatar_url: null,
      status: "ACTIVE",
    },
  },
  "nguyen.van.an@example.com": {
    isPlatformAdmin: false,
    account: {
      id: "7b0f5c1e-3a52-4c1f-9a7e-2f0d6c8b4a11",
      email: "nguyen.van.an@example.com",
      display_name: "Nguyễn Văn An",
      full_name: "Nguyễn Văn An",
      phone: "0901234567",
      avatar_url: null,
      status: "ACTIVE",
    },
  },
  "tung.vo.dn@gmail.com": {
    isPlatformAdmin: false,
    account: {
      id: "f9a3d5b7-2c8e-4f1a-b6d4-3e7c9a1f5b08",
      email: "tung.vo.dn@gmail.com",
      display_name: "Võ Thanh Tùng",
      full_name: "Võ Thanh Tùng",
      phone: null,
      avatar_url: null,
      status: "INACTIVE",
    },
  },
};

/**
 * Mock of `POST /api/v1/sessions`. A wrong email or password answers `AUTH_INVALID_CREDENTIALS`
 * without saying which one; a locked account answers `AUTH_ACCOUNT_LOCKED` (business rule 2.3).
 * On success it sets the cookies the gateway would set: the session, and the platform role
 * read by the admin mocks.
 */
export function mockSignIn(email: string, password: string): ApiResponse<SignInResultDto> {
  const entry = MOCK_SIGN_IN_ACCOUNTS[email.trim().toLowerCase()];
  if (!entry || password !== MOCK_PASSWORD) {
    throw new ApiError(API_ERROR_CODES.invalidCredentials, "Invalid email or password", 401);
  }
  if (entry.account.status === "INACTIVE") {
    throw new ApiError(API_ERROR_CODES.accountLocked, "Account locked by platform admin", 403);
  }
  writeMockCookie(SESSION_COOKIE_NAME, MOCK_SESSION_VALUES.active);
  writeMockCookie(MOCK_PLATFORM_ROLE_COOKIE, entry.isPlatformAdmin ? "admin" : null);
  return {
    data: {
      account: entry.account,
      platform_role_code: entry.isPlatformAdmin ? "PLATFORM_ADMIN" : null,
    },
    meta: {},
  };
}
