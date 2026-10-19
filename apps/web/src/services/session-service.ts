import { API_PATHS, IS_MOCK_API } from "@/config/api";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import { clearMockSessionCookie, withMockLatency } from "@/mocks/mock-utils";
import { mockGetCurrentAccount } from "@/mocks/session.mock";
import { mockSignIn } from "@/mocks/sign-in.mock";
import type { Account, AccountDto, SignInResult, SignInResultDto } from "@/types/account";

function toAccount(dto: AccountDto): Account {
  return {
    id: dto.id,
    email: dto.email,
    displayName: dto.display_name,
    fullName: dto.full_name,
    avatarUrl: dto.avatar_url,
    phone: dto.phone,
  };
}

/**
 * Loads the signed-in buyer.
 * @returns the account, or null for a guest (no session at all)
 * @throws ApiError when the session ended (expired, revoked, locked) or the call failed
 */
export async function fetchCurrentAccount(): Promise<Account | null> {
  try {
    const response = IS_MOCK_API
      ? await withMockLatency(mockGetCurrentAccount)
      : await apiRequest<AccountDto>(API_PATHS.currentAccount);
    return toAccount(response.data);
  } catch (error) {
    if (isApiError(error) && error.code === API_ERROR_CODES.unauthenticated) {
      return null;
    }
    throw error;
  }
}

/**
 * Ends the current session on the gateway, which clears the session cookie.
 * @throws ApiError when the gateway rejects the request
 */
export async function endCurrentSession(): Promise<void> {
  if (IS_MOCK_API) {
    await withMockLatency(clearMockSessionCookie);
    return;
  }
  await apiRequest<null>(API_PATHS.currentSession, { method: "DELETE" });
}

/**
 * Forgets a session the gateway has already ended. In production the gateway
 * clears its cookie in the 401/403 response; mock mode clears the mock cookie.
 */
export function forgetEndedSession(): void {
  if (IS_MOCK_API) clearMockSessionCookie();
}

/**
 * Signs in with email and password; the gateway sets the session cookie.
 * @throws ApiError `AUTH_INVALID_CREDENTIALS` for a wrong email or password,
 *   `AUTH_ACCOUNT_LOCKED` for a locked account, or when the call failed
 */
export async function signInWithPassword(email: string, password: string): Promise<SignInResult> {
  const response = IS_MOCK_API
    ? await withMockLatency(() => mockSignIn(email, password))
    : await apiRequest<SignInResultDto>(API_PATHS.sessions, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
  return {
    account: toAccount(response.data.account),
    isPlatformAdmin: response.data.platform_role_code === "PLATFORM_ADMIN",
  };
}
