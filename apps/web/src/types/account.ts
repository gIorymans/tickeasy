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
