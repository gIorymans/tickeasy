// Tickeasy offline ticket wallet (TASK 11). Keeps "Vé của tôi" and the ticket detail pages, with the
// static assets they load, so they open at a venue without network. Ticket data and QR keys are not
// cached here: they live in IndexedDB (src/lib/tickets/offline-wallet.ts). Every other page and
// request goes to the network untouched.

const PAGE_CACHE = "tickeasy-ticket-pages";
const ASSET_CACHE = "tickeasy-ticket-assets";
/** `/my-tickets` and `/my-tickets/{ticketId}`, with or without the `/en` prefix. */
const TICKET_PAGE_PATH = /^\/(?:en\/)?my-tickets(?:\/[^/]+)?\/?$/;
const STATIC_ASSET_PREFIX = "/_next/static/";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

function isTicketPageUrl(href) {
  const url = new URL(href);
  return url.origin === self.location.origin && TICKET_PAGE_PATH.test(url.pathname);
}

/** Pages are kept by path: `?tab=past` opens the same cached page. */
function pageCacheKey(href) {
  const url = new URL(href);
  return `${url.origin}${url.pathname}`;
}

function isCacheable(response) {
  // A redirect (e.g. to sign-in) or an error page must never be served as the ticket page.
  return response.ok && !response.redirected && response.type === "basic";
}

async function networkFirstPage(request) {
  const cache = await caches.open(PAGE_CACHE);
  try {
    const response = await fetch(request);
    if (isCacheable(response)) await cache.put(pageCacheKey(request.url), response.clone());
    return response;
  } catch (error) {
    const cached = await cache.match(pageCacheKey(request.url));
    if (cached) return cached;
    throw error;
  }
}

async function networkFirstAsset(event) {
  const { request } = event;
  try {
    const response = await fetch(request);
    if (isCacheable(response)) {
      const client = event.clientId ? await self.clients.get(event.clientId) : null;
      // Only assets of ticket pages are kept, so browsing the rest of the site does not fill the cache.
      if (client && isTicketPageUrl(client.url)) {
        const cache = await caches.open(ASSET_CACHE);
        await cache.put(request, response.clone());
      }
    }
    return response;
  } catch (error) {
    const cached = await caches.match(request);
    if (cached) return cached;
    throw error;
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    if (TICKET_PAGE_PATH.test(url.pathname)) event.respondWith(networkFirstPage(request));
    return;
  }
  if (url.pathname.startsWith(STATIC_ASSET_PREFIX)) event.respondWith(networkFirstAsset(event));
});

async function cacheAll(cacheName, paths, toKey) {
  const cache = await caches.open(cacheName);
  await Promise.all(
    paths.map(async (path) => {
      const url = new URL(path, self.location.origin);
      if (url.origin !== self.location.origin) return;
      try {
        const response = await fetch(url, { credentials: "same-origin" });
        if (isCacheable(response)) await cache.put(toKey(url.href), response);
      } catch {
        // Offline or the server is down: the copy saved on an earlier visit stays in place.
      }
    }),
  );
}

self.addEventListener("message", (event) => {
  const message = event.data;
  if (!message || message.type !== "CACHE_TICKET_PAGES") return;
  const pages = Array.isArray(message.pages) ? message.pages.filter((path) => TICKET_PAGE_PATH.test(path)) : [];
  const assets = Array.isArray(message.assets)
    ? message.assets.filter((path) => typeof path === "string" && path.startsWith(STATIC_ASSET_PREFIX))
    : [];
  event.waitUntil(
    Promise.all([cacheAll(PAGE_CACHE, pages, pageCacheKey), cacheAll(ASSET_CACHE, assets, (href) => href)]),
  );
});
