import { SESSION_COOKIE_NAME } from "@/lib/auth/session-cookie";

const MOCK_LATENCY_MS = 300;

/**
 * Simulates gateway latency so loading states are exercised in mock mode.
 * @param signal aborts the simulated request the way `fetch` does, rejecting with `AbortError`
 * @param delayMs simulated latency, longer for calls whose pending state needs checking
 */
export function withMockLatency<T>(produce: () => T, signal?: AbortSignal, delayMs = MOCK_LATENCY_MS): Promise<T> {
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
    }, delayMs);
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort", abort, { once: true });
  });
}

/** Reads a cookie value in the browser; null on the server or when absent. */
export function readMockCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const entry = document.cookie.split("; ").find((item) => item.startsWith(`${name}=`));
  return entry ? decodeURIComponent(entry.split("=")[1] ?? "") : null;
}

/** Reads the mock session cookie value in the browser; null on the server or when absent. */
export function readMockSessionCookie(): string | null {
  return readMockCookie(SESSION_COOKIE_NAME);
}

export function clearMockSessionCookie(): void {
  document.cookie = `${SESSION_COOKIE_NAME}=; path=/; max-age=0`;
}

/**
 * Writes or (with null) removes a mock cookie, the way the gateway would set its own.
 * @param name cookie name
 */
export function writeMockCookie(name: string, value: string | null): void {
  document.cookie =
    value === null ? `${name}=; path=/; max-age=0` : `${name}=${encodeURIComponent(value)}; path=/`;
}
