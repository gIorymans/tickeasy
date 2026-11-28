import { clear, createStore, get, set, type UseStore } from "idb-keyval";

// Local copies of the documents chosen in the organizer application, keyed by the upload key. The
// gateway keeps uploaded documents encrypted and gives the applicant no way to read them back, so
// this is the only source of a thumbnail after leaving the step or reloading the page. Removed on
// sign-out with the rest of the account's data on this device.

const DATABASE_NAME = "tickeasy-organizer-documents";
const STORE_NAME = "previews";

const memory = new Map<string, File>();
let store: UseStore | null = null;

function previewStore(): UseStore | null {
  if (typeof window === "undefined" || !("indexedDB" in window)) return null;
  store ??= createStore(DATABASE_NAME, STORE_NAME);
  return store;
}

/** Keeps the chosen file for the uploaded document `key`; a storage failure only loses the thumbnail. */
export function saveDocumentPreview(key: string, file: File): void {
  memory.set(key, file);
  const target = previewStore();
  if (target) set(key, file, target).catch(() => undefined);
}

/** The file kept for `key` in this tab, without waiting for IndexedDB. */
export function peekDocumentPreview(key: string): File | null {
  return memory.get(key) ?? null;
}

/** The file kept for `key`, read from IndexedDB after a reload. */
export async function loadDocumentPreview(key: string): Promise<File | null> {
  const cached = memory.get(key);
  if (cached) return cached;
  const target = previewStore();
  if (!target) return null;
  try {
    const file = await get<File>(key, target);
    if (!file) return null;
    memory.set(key, file);
    return file;
  } catch {
    return null;
  }
}

/** Removes every kept document from this device, on sign-out or when the session ended. */
export async function clearDocumentPreviews(): Promise<void> {
  memory.clear();
  const target = previewStore();
  if (!target) return;
  try {
    await clear(target);
  } catch (error) {
    console.error("Organizer document previews could not be cleared", error);
  }
}
