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

/** Signed-in account and whether it may open the platform admin area. */
export interface SignInResult {
  account: Account;
  isPlatformAdmin: boolean;
}
