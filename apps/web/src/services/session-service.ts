import { IDENTITY_API_PATHS } from "@/config/identity";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { identityDataRequest } from "@/lib/identity/client";
import type {
  Account,
  AccountDto,
  IdentityAccountDto,
  IdentitySignInResultDto,
  SignInResult,
  SignInResultDto,
} from "@/types/account";

/** Maps the gateway account payload to the UI shape. */
export function toAccount(dto: AccountDto): Account {
  return {
    id: dto.id,
    email: dto.email,
    displayName: dto.display_name,
    fullName: dto.full_name,
    avatarUrl: dto.avatar_url,
    phone: dto.phone,
  };
}

/** Maps the camelCase Identity account contract to the UI account shape. */
export function toIdentityAccount(dto: IdentityAccountDto): Account {
  return {
    id: dto.id,
    email: dto.email,
    displayName: dto.displayName,
    fullName: dto.fullName,
    avatarUrl: dto.avatarUrl,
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
    const account = await identityDataRequest<IdentityAccountDto>(
      IDENTITY_API_PATHS.currentAccount,
      { cache: "no-store" },
    );
    return toIdentityAccount(account);
  } catch (error) {
    if (
      isApiError(error) &&
      (error.code === API_ERROR_CODES.unauthenticated ||
        error.code === API_ERROR_CODES.unauthorized)
    ) {
      return null;
    }
    throw error;
  }
}

/**
 * Ends the current session through the BFF, which clears both HttpOnly cookies.
 * @throws ApiError when Identity rejects the request
 */
export async function endCurrentSession(): Promise<void> {
  await identityDataRequest<{ loggedOut: boolean }>(IDENTITY_API_PATHS.currentSession, {
    method: "DELETE",
  });
}

/** Maps a new session payload to the UI shape. */
export function toSignInResult(dto: SignInResultDto): SignInResult {
  return {
    account: toAccount(dto.account),
    isPlatformAdmin: dto.platform_role_code === "PLATFORM_ADMIN",
  };
}

/** Maps the camelCase Identity sign-in contract after the BFF has removed tokens. */
export function toIdentitySignInResult(dto: IdentitySignInResultDto): SignInResult {
  return {
    account: {
      id: dto.account.id,
      email: dto.account.email,
      displayName: dto.account.displayName,
      fullName: null,
      avatarUrl: null,
      phone: null,
    },
    isPlatformAdmin: dto.account.roles.includes("PLATFORM_ADMIN"),
  };
}

/**
 * Signs in with email and password; the BFF stores both tokens in HttpOnly cookies.
 * @throws ApiError `AUTH_INVALID_CREDENTIALS` for a wrong email or password,
 *   `AUTH_ACCOUNT_LOCKED` for a locked account, or when the call failed
 */
export async function signInWithPassword(email: string, password: string): Promise<SignInResult> {
  const result = await identityDataRequest<IdentitySignInResultDto>(IDENTITY_API_PATHS.sessions, {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  return toIdentitySignInResult(result);
}
