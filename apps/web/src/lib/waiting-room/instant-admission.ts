import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { joinWaitingRoom } from "@/services/waiting-room-service";
import { trackWaitingRoomEntry } from "./entry-storage";

/**
 * Joins the session's queue without leaving the current page. The gateway admits a buyer at once
 * when nobody is waiting and the current admission batch has room; the queue pass is then kept for
 * booking step 1, so the buyer never sees the waiting room. A waiting entry is remembered too, so
 * the waiting room resumes it instead of joining again.
 * @param sessionId `event_sessions` id
 * @returns true when the buyer holds a queue pass now; false when they have to wait or the join
 *   failed (the waiting room then shows the place or the failure)
 */
export async function tryInstantAdmission(sessionId: string): Promise<boolean> {
  try {
    const entry = trackWaitingRoomEntry(await joinWaitingRoom({ sessionId }));
    return entry.status === "ADMITTED" && entry.pass !== null;
  } catch {
    return false;
  }
}

/** Whether the gateway refused a booking request for lack of a queue pass. */
export function isAdmissionRequired(error: unknown): boolean {
  return isApiError(error) && error.code === API_ERROR_CODES.admissionRequired;
}

/**
 * Runs a booking request that needs a queue pass while the waiting room is on. On
 * `GATEWAY_ADMISSION_REQUIRED` it tries an instant admission and runs the request once more; the
 * gateway refuses before forwarding, so repeating a hold is safe.
 * @throws the original admission error when the buyer has to queue, or any other failure
 */
export async function withInstantAdmission<T>(sessionId: string, request: () => Promise<T>): Promise<T> {
  try {
    return await request();
  } catch (error) {
    if (!isAdmissionRequired(error) || !(await tryInstantAdmission(sessionId))) throw error;
    return request();
  }
}
