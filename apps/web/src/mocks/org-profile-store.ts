import { ApiError } from "@/lib/api/api-error";
import type { ProfileMockState } from "@/types/org-profile";

export const PROFILE_STORAGE_KEY = "tickeasy.org-profile.v1";

/** Read the local mock transaction; malformed or unavailable storage is an explicit error. */
export function readProfileState(): ProfileMockState | null {
  try {
    const raw = localStorage.getItem(PROFILE_STORAGE_KEY);
    return raw ? JSON.parse(raw) as ProfileMockState : null;
  } catch { throw new ApiError("ORG_PROFILE_STORAGE", "Profile storage unavailable", 503); }
}

/** Save atomically before reporting a successful mock mutation. */
export function writeProfileState(state: ProfileMockState): void {
  try { localStorage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(state)); }
  catch { throw new ApiError("ORG_PROFILE_STORAGE", "Profile storage unavailable", 503); }
}
