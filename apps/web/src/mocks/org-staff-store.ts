import { ApiError } from "@/lib/api/api-error";
import type { StaffMockState } from "@/types/org-staff";

const KEY = "tickeasy.org-staff.v1";

/** Read shared mock membership/assignment changes without depending on workspace fixtures. */
export function readStaffState(): StaffMockState | null {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) as StaffMockState : null;
  } catch {
    throw new ApiError("STAFF_STORAGE", "Cannot read staff storage", 503);
  }
}

/** Persist the full mock transaction; storage failures remain visible to the caller. */
export function writeStaffState(state: StaffMockState): void {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { throw new ApiError("STAFF_STORAGE", "Cannot save staff storage", 503); }
}
