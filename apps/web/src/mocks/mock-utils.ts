import { SESSION_COOKIE_NAME } from "@/lib/auth/session-cookie";

const MOCK_LATENCY_MS = 300;

/**
 * Simulates gateway latency so loading states are exercised in mock mode.
 * @param signal aborts the simulated request the way `fetch` does, rejecting with `AbortError`
 */
export function withMockLatency<T>(produce: () => T, signal?: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    const abort = () => {
      clearTimeout(timer);
      reject(new DOMException("Mock request aborted", "AbortError"));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      try {
        resolve(produce());
      } catch (error) {
        reject(error);
      }
    }, MOCK_LATENCY_MS);
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
  });
}

/** Reads the mock session cookie value in the browser; null on the server or when absent. */
export function readMockSessionCookie(): string | null {
  if (typeof document === "undefined") return null;
  const entry = document.cookie
    .split("; ")
    .find((item) => item.startsWith(`${SESSION_COOKIE_NAME}=`));
  return entry ? decodeURIComponent(entry.split("=")[1] ?? "") : null;
}

export function clearMockSessionCookie(): void {
  document.cookie = `${SESSION_COOKIE_NAME}=; path=/; max-age=0`;
}
