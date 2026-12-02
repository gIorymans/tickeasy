import type { ApiResponse } from "@/lib/api/types";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session-cookie";
import type { AccountDto, SignInResultDto } from "@/types/account";
import { MOCK_PLATFORM_ROLE_COOKIE } from "./admin.mock";
import { writeMockCookie } from "./mock-utils";
import { MOCK_SESSION_ACCOUNT_KEY, MOCK_SESSION_VALUES } from "./session.mock";

export { MOCK_PASSWORD, MOCK_SIGN_IN_ACCOUNTS } from "./mock-accounts";

/**
 * Sets the cookies the gateway would set on a new session: the session, and the platform role
 * read by the admin mocks.
 */
export function startMockSession(account: AccountDto, isPlatformAdmin: boolean): ApiResponse<SignInResultDto> {
  sessionStorage.setItem(MOCK_SESSION_ACCOUNT_KEY, JSON.stringify(account));
  writeMockCookie(SESSION_COOKIE_NAME, MOCK_SESSION_VALUES.active);
  writeMockCookie(MOCK_PLATFORM_ROLE_COOKIE, isPlatformAdmin ? "admin" : null);
  return {
    data: { account, platform_role_code: isPlatformAdmin ? "PLATFORM_ADMIN" : null },
    meta: {},
  };
}
