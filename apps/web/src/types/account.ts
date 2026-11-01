/** Account status values from identity-service `account_status`. */
export type AccountStatus = "ACTIVE" | "INACTIVE";

/** Gateway payload for the signed-in account (fields mirror identity-service `accounts`). */
export interface AccountDto {
  id: string;
  email: string;
  display_name: string | null;
  full_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  status: AccountStatus;
}

/** Identity REST payload of `GET /api/v1/accounts/me` (D19: camelCase). */
export interface IdentityAccountDto {
  id: string;
  email: string;
  displayName: string | null;
  fullName: string | null;
  phone: string | null;
  avatarUrl: string | null;
  status: AccountStatus | "LOCKED" | "DELETED";
  roles: string[];
}

/** Signed-in buyer as used by the UI. */
export interface Account {
  id: string;
  email: string;
  displayName: string | null;
  fullName: string | null;
  avatarUrl: string | null;
  /** Contact phone, not a sign-in method (rule 2.1). */
  phone: string | null;
}

/** Gateway payload of a successful sign-in (`POST /api/v1/sessions`). */
export interface SignInResultDto {
  account: AccountDto;
  /** Platform role code (identity `roles.code`, scope `PLATFORM`), null for other accounts. */
  platform_role_code: "PLATFORM_ADMIN" | null;
}

/** Identity REST payload after a password sign-in; tokens are removed by the BFF. */
export interface IdentitySignInResultDto {
  tokenType: "Bearer";
  expiresIn: number;
  account: Pick<IdentityAccountDto, "id" | "email" | "displayName" | "roles"> & {
    organizationId: string | null;
  };
}

/** Signed-in account and whether it may open the platform admin area. */
export interface SignInResult {
  account: Account;
  isPlatformAdmin: boolean;
}

/**
 * Gateway payload after an email code is sent (sign-up, resend, password reset). Times are in
 * seconds so the client clock does not matter.
 */
export interface EmailCodeChallengeDto {
  /** Wait before another code may be requested. */
  resend_after_seconds: number;
  /** How long the code stays valid. */
  expires_in_seconds: number;
}

/** An email code that was just sent. */
export interface EmailCodeChallenge {
  email: string;
  resendAfterSeconds: number;
  expiresInSeconds: number;
}

/** Sign-up with email and password (`POST /api/v1/registrations`). */
export interface RegistrationInput {
  fullName: string;
  email: string;
  password: string;
  /** Terms of use and personal data policy; the gateway stores the current versions and time (rule 2.1). */
  acceptedTerms: true;
}

/** New password set with an email code (`POST /api/v1/password-resets/confirm`). */
export interface PasswordResetInput {
  email: string;
  code: string;
  newPassword: string;
}
