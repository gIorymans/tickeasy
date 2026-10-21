import type { AccountDto } from "@/types/account";

/** Password shared by every seeded mock account, listed on the dev page `/dev/mock`. */
export const MOCK_PASSWORD = "Tickeasy@2026";

export interface MockSignInAccount {
  account: AccountDto;
  isPlatformAdmin: boolean;
  /** False until the email code is confirmed (rule 2.1); sign-in then asks for the code. */
  emailVerified: boolean;
}

/** Seeded mock accounts accepted by the sign-in mock, keyed by email (lower case). */
export const MOCK_SIGN_IN_ACCOUNTS: Record<string, MockSignInAccount> = {
  "thao.le@tickeasy.vn": {
    isPlatformAdmin: true,
    emailVerified: true,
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
    emailVerified: true,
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
    emailVerified: true,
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
  "ha.tran.kh@example.com": {
    isPlatformAdmin: false,
    emailVerified: false,
    account: {
      id: "c4d2a8e6-1b7f-4e3a-9c5d-8f0b2e6a4c19",
      email: "ha.tran.kh@example.com",
      display_name: "Trần Thu Hà",
      full_name: "Trần Thu Hà",
      phone: null,
      avatar_url: null,
      status: "ACTIVE",
    },
  },
};

/** Account the Google sign-in mock returns, as if Google answered with this verified email. */
export const MOCK_GOOGLE_ACCOUNT: AccountDto = {
  id: "5e1b9d3f-7a2c-4b8e-a6f0-3d9c1e7b5a24",
  email: "minh.pham.gg@gmail.com",
  display_name: "Phạm Quang Minh",
  full_name: "Phạm Quang Minh",
  phone: null,
  avatar_url: null,
  status: "ACTIVE",
};

/**
 * Accounts created and passwords changed in mock mode live in sessionStorage, so a sign-up survives
 * a reload of the tab (sign in again, then confirm the code) and is gone in a new tab.
 */
const STORAGE_KEY = "tickeasy_mock_accounts";

interface StoredAccount extends MockSignInAccount {
  password: string | null;
}

type AccountStore = Record<string, StoredAccount | null>;

function readStore(): AccountStore {
  if (typeof sessionStorage === "undefined") return {};
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) ?? "{}") as AccountStore;
  } catch {
    // A hand-edited or outdated value only resets the mock accounts.
    return {};
  }
}

function writeStore(store: AccountStore): void {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(store));
}

const normalize = (email: string) => email.trim().toLowerCase();

/**
 * Finds a mock account with its current password.
 * @param email any case, surrounding spaces ignored
 * @returns the account, or null when no account uses this email
 */
export function findMockAccount(email: string): StoredAccount | null {
  const key = normalize(email);
  const store = readStore();
  const stored = store[key];
  if (key in store) return stored ?? null;
  if (key === MOCK_GOOGLE_ACCOUNT.email) return { account: MOCK_GOOGLE_ACCOUNT, isPlatformAdmin: false, emailVerified: true, password: null };
  const seeded = MOCK_SIGN_IN_ACCOUNTS[key];
  return seeded ? { ...seeded, password: MOCK_PASSWORD } : null;
}

/** Resolves Google by its immutable account ID, including an email changed from the profile. */
export function findMockGoogleAccount(): AccountDto | null {
  const store = readStore();
  const current = Object.values(store).find((entry) => entry?.account.id === MOCK_GOOGLE_ACCOUNT.id);
  if (current) return current.account;
  return MOCK_GOOGLE_ACCOUNT.email in store ? null : MOCK_GOOGLE_ACCOUNT;
}

/** Writes an account (new sign-up, verified email, new password) into the session store. */
export function saveMockAccount(entry: StoredAccount): void {
  writeStore({ ...readStore(), [normalize(entry.account.email)]: entry });
}

/** Releases an email after an email change or anonymization, including seeded mock accounts. */
export function removeMockAccount(email: string): void {
  writeStore({ ...readStore(), [normalize(email)]: null });
}
