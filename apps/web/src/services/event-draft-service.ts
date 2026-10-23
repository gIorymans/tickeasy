import type { ApiResponse } from "@/lib/api/types";
import { eventDraftSchema, type EventDraftValues } from "@/lib/organization/event-draft";

interface SavedEventDraft { values: EventDraftValues; updatedAt: string }
const DATABASE = "tickeasy-event-drafts";
const STORE = "drafts";

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("EVENT_DRAFT_STORAGE_BLOCKED"));
  });
}

/** Browser-local draft adapter until the Gateway draft API is available. Banner data persists too. */
export async function loadEventDraft(key: string): Promise<ApiResponse<SavedEventDraft | null>> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE).objectStore(STORE).get(key);
      request.onsuccess = () => {
        const saved = request.result as SavedEventDraft | undefined;
        if (!saved) { resolve({ data: null, meta: {} }); return; }
        const parsed = eventDraftSchema.safeParse(saved.values);
        if (!parsed.success || typeof saved.updatedAt !== "string" || !Number.isFinite(Date.parse(saved.updatedAt))) {
          reject(new Error("EVENT_DRAFT_INVALID")); return;
        }
        resolve({ data: { values: parsed.data, updatedAt: saved.updatedAt }, meta: {} });
      };
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

/** Save an incomplete draft atomically, returning the UTC save time after the transaction commits. */
export async function saveEventDraft(key: string, values: EventDraftValues): Promise<ApiResponse<SavedEventDraft>> {
  const db = await openDatabase();
  const saved = { values: eventDraftSchema.parse(values), updatedAt: new Date().toISOString() };
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(saved, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error("EVENT_DRAFT_SAVE_ABORTED"));
    });
    return { data: saved, meta: {} };
  } finally { db.close(); }
}

/** Remove a browser draft after pending writes have been drained by its owner. */
export async function deleteEventDraft(key: string): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error ?? new Error("EVENT_DRAFT_DELETE_ABORTED"));
    });
  } finally { db.close(); }
}
