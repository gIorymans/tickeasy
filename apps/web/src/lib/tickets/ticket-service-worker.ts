// Registers public/sw.js, which keeps the ticket pages and their assets available offline
// (techstack.md: idb-keyval plus a hand-written service worker, no PWA plugin).

const SERVICE_WORKER_URL = "/sw.js";

/** Message understood by public/sw.js. */
interface CacheTicketPagesMessage {
  type: "CACHE_TICKET_PAGES";
  /** Same-origin page paths to fetch and keep, e.g. `/my-tickets`, `/en/my-tickets`. */
  pages: string[];
  /** Same-origin `/_next/static/` assets the current page already loaded. */
  assets: string[];
}

function loadedStaticAssets(): string[] {
  return performance
    .getEntriesByType("resource")
    .map((entry) => new URL(entry.name, window.location.href))
    .filter((url) => url.origin === window.location.origin && url.pathname.startsWith("/_next/static/"))
    .map((url) => url.pathname + url.search);
}

/**
 * Registers the ticket service worker and asks it to keep the given pages, plus every static asset
 * this page loaded before the worker took control, so the pages open again without network.
 * @param pages locale-prefixed page paths
 * @returns false when the browser has no service worker support (the wallet then only works
 *   while the tab stays open)
 * @throws DOMException when registration fails (e.g. the script cannot be fetched)
 */
export async function keepTicketPagesOffline(pages: string[]): Promise<boolean> {
  if (!("serviceWorker" in navigator)) return false;
  await navigator.serviceWorker.register(SERVICE_WORKER_URL, { scope: "/" });
  const registration = await navigator.serviceWorker.ready;
  const message: CacheTicketPagesMessage = { type: "CACHE_TICKET_PAGES", pages, assets: loadedStaticAssets() };
  registration.active?.postMessage(message);
  return true;
}
