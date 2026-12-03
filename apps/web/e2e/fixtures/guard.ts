import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test as base, expect, type ConsoleMessage, type Request, type Response } from "@playwright/test";
import { refreshAuthStatesIfExpiring } from "../global-setup";

const WEB_ROOT = path.resolve(__dirname, "..", "..");
export const NEXT_SERVER_LOG_PATH = path.join(os.tmpdir(), "tickeasy-e2e-next-server.log");
const BE_ERROR_CODES_PATH = path.join(WEB_ROOT, "e2e", ".generated", "be-error-codes.json");

export interface AllowedAuth4xxRule {
  method: string;
  pathPattern: RegExp;
  status: number;
  reason: string;
}

/**
 * Default 4xx exceptions for normal authentication flows.
 * A 401 on any other endpoint still fails unless immediately followed by a successful
 * token refresh (2xx) or explicitly declared via `expectApiError(code)`.
 */
export const ALLOWED_AUTH_4XX: readonly AllowedAuth4xxRule[] = [
  {
    method: "GET",
    pathPattern: /^\/api\/(?:identity|dev-gateway\/api\/v1|v1)\/(?:v1\/)?accounts\/me$/,
    status: 401,
    reason: "Unauthenticated session probe on /accounts/me before sign-in.",
  },
  {
    method: "POST",
    pathPattern: /^\/api\/(?:identity|dev-gateway\/api\/v1|v1)\/(?:v1\/)?sessions\/current\/refresh$/,
    status: 401,
    reason: "Session refresh attempt when no active session exists.",
  },
];

const REFRESH_PATH_PATTERN =
  /^\/api\/(?:identity|dev-gateway\/api\/v1|v1)\/(?:v1\/)?sessions\/current\/refresh$/;

export interface AllowedConsoleRule {
  pattern: RegExp;
  reason: string;
}

/**
 * Short allowlist for browser console.error messages.
 * Keep this list minimal and justify every entry.
 */
export const ALLOWED_CONSOLE: readonly AllowedConsoleRule[] = [
  {
    pattern: /^Failed to load resource: the server responded with a status of \d{3}\b/,
    reason:
      "Chromium logs this automatically for HTTP 4xx/5xx responses; HTTP error rules are strictly enforced by the network response guard.",
  },
  {
    pattern: /^Error:\s+Route "[^"]+": Could not validate that a segment in your UI has instant navigation\./,
    reason:
      "Next.js 16 dev-only partialPrefetching validation notice mirrored to browser console on client-guarded layouts (e.g. /admin).",
  },
  {
    pattern: /^Failed to load resource: net::ERR_NAME_NOT_RESOLVED @ https:\/\/cdn\.tickeasy\.test\//,
    reason:
      "Dev seed data sets payment_methods.icon_url to the non-resolvable cdn.tickeasy.test fixture host; the method list itself uses bundled brand logos.",
  },
];

const SERVER_LOG_ERROR_PATTERNS: readonly RegExp[] = [
  /^\s*⨯\s/,
  /\b(?:Error|TypeError|ReferenceError|SyntaxError|RangeError|URIError|EvalError):\s/,
  /\b(?:UnhandledPromiseRejection|unhandledRejection|uncaughtException)\b/,
  /\b(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+\S+\s+5\d{2}\b/,
  /\bstatus[=:\s]+5\d{2}\b/i,
];

/**
 * Short allowlist for expected dev-mode Next.js server log lines.
 * Keep minimal and justify every entry.
 */
export const ALLOWED_SERVER_LOG: readonly AllowedConsoleRule[] = [
  {
    pattern: /^Error:\s+getaddrinfo ENOTFOUND example\.invalid\b/,
    reason:
      "Dev catalog load-test fixtures intentionally use RFC 2606 example.invalid poster URLs (see next.config.ts) to exercise EventPoster fallback.",
  },
  {
    pattern: /^GET\s+\/_next\/image\?url=https%3A%2F%2Fexample\.invalid%2F\S+\s+500\b/,
    reason:
      "Next.js image optimizer returns 500 when fetching the intentional example.invalid dev fixture poster URLs.",
  },
  {
    pattern: /^Error:\s+Route "[^"]+": Could not validate that a segment in your UI has instant navigation\./,
    reason:
      "Next.js 16 dev-only partialPrefetching validation notice on client-guarded layouts (e.g. /admin).",
  },
];

const ANSI_ESCAPE_RE = /\u001b\[[0-9;]*[a-zA-Z]/g;

interface BeErrorCodesFile {
  codes?: unknown;
}

let cachedBeErrorCodes: Set<string> | null | undefined;
let warnedMissingBeErrorCodes = false;

function loadBeErrorCodes(): Set<string> | null {
  if (cachedBeErrorCodes !== undefined) {
    return cachedBeErrorCodes;
  }

  if (!fs.existsSync(BE_ERROR_CODES_PATH)) {
    if (!warnedMissingBeErrorCodes) {
      warnedMissingBeErrorCodes = true;
      console.warn(
        `[guard] Optional file not found: ${BE_ERROR_CODES_PATH}. ` +
          "Skipping BE error code membership check (other guard checks remain active). " +
          "Generate it locally with: node scripts/check-error-codes.mjs --emit e2e/.generated/be-error-codes.json",
      );
    }
    cachedBeErrorCodes = null;
    return null;
  }

  const raw = fs.readFileSync(BE_ERROR_CODES_PATH, "utf8");
  const parsed = JSON.parse(raw) as BeErrorCodesFile;
  if (!Array.isArray(parsed.codes)) {
    throw new Error(`[guard] Invalid format in ${BE_ERROR_CODES_PATH}: expected a "codes" array.`);
  }
  cachedBeErrorCodes = new Set(parsed.codes.filter((item): item is string => typeof item === "string"));
  return cachedBeErrorCodes;
}

function getAllowedExternalOrigins(): Set<string> {
  const origins = new Set<string>([
    "http://tickeasy-dev:9000",
    "http://100.101.224.112:9000",
    "http://localhost:9000",
    "http://127.0.0.1:9000",
    // Dev seed of payment_methods.icon_url (MOMO_WALLET) points at this fixture host.
    "https://cdn.tickeasy.test",
  ]);
  const extra = process.env.IMAGE_REMOTE_BASE_URLS ?? "";
  for (const entry of extra.split(",").map((s) => s.trim()).filter(Boolean)) {
    try {
      origins.add(new URL(entry).origin);
    } catch {
      // Ignore malformed env entries.
    }
  }
  return origins;
}

function isAllowedRequestUrl(rawUrl: string, baseOrigin: string, allowedExternalOrigins: Set<string>): boolean {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return true;
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return true;
  }

  if (parsed.origin === baseOrigin) {
    return true;
  }

  // Allow localhost <-> 127.0.0.1 on the same port as baseURL.
  try {
    const base = new URL(baseOrigin);
    if (
      parsed.port === base.port &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") &&
      (base.hostname === "localhost" || base.hostname === "127.0.0.1")
    ) {
      return true;
    }
  } catch {
    // Ignore malformed baseOrigin.
  }

  // Allowlist: Goong maps/places, Buglog widget, MinIO presigned URLs.
  if (/(?:^|\.)goong\.io$/i.test(parsed.hostname)) {
    return true;
  }
  if (/(?:^|\.)buglog\.com$/i.test(parsed.hostname)) {
    return true;
  }
  if (allowedExternalOrigins.has(parsed.origin)) {
    return true;
  }

  return false;
}

function extractErrorCode(body: unknown): string | null {
  if (typeof body !== "object" || body === null) {
    return null;
  }
  const record = body as Record<string, unknown>;
  if (typeof record.code === "string" && record.code.trim().length > 0) {
    return record.code.trim();
  }
  if (typeof record.error === "object" && record.error !== null) {
    const nested = record.error as Record<string, unknown>;
    if (typeof nested.code === "string" && nested.code.trim().length > 0) {
      return nested.code.trim();
    }
  }
  return null;
}

function getFileSizeSafe(filePath: string): number {
  try {
    return fs.statSync(filePath).size;
  } catch {
    return 0;
  }
}

function readLogSlice(filePath: string, startOffset: number): string {
  try {
    const stat = fs.statSync(filePath);
    if (stat.size <= startOffset) {
      return "";
    }
    const length = stat.size - startOffset;
    const buffer = Buffer.alloc(length);
    const fd = fs.openSync(filePath, "r");
    try {
      fs.readSync(fd, buffer, 0, length, startOffset);
    } finally {
      fs.closeSync(fd);
    }
    return buffer.toString("utf8").replace(ANSI_ESCAPE_RE, "");
  } catch {
    return "";
  }
}

function findServerLogErrors(logSlice: string): string[] {
  if (!logSlice) return [];
  const matches: string[] = [];
  for (const line of logSlice.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (ALLOWED_SERVER_LOG.some((rule) => rule.pattern.test(trimmed))) {
      continue;
    }
    if (SERVER_LOG_ERROR_PATTERNS.some((pattern) => pattern.test(trimmed))) {
      matches.push(trimmed);
    }
  }
  return matches;
}

export interface ExpectApiErrorOptions {
  status?: number;
  pathPattern?: RegExp;
}

interface ExpectedApiErrorRule {
  code: string;
  status?: number;
  pathPattern?: RegExp;
}

export interface ApiResponseRecord {
  timestamp: number;
  method: string;
  url: string;
  pathname: string;
  status: number;
  code: string | null;
  allowedReason?: string;
}

export interface GuardController {
  expectApiError: (code: string, options?: ExpectApiErrorOptions) => void;
  allowZeroApiCalls: (reason?: string) => void;
  getApiRecords: () => readonly ApiResponseRecord[];
}

export interface GuardFixtures {
  guard: GuardController;
  expectApiError: (code: string, options?: ExpectApiErrorOptions) => void;
  allowZeroApiCalls: (reason?: string) => void;
}

export const test = base.extend<GuardFixtures>({
  guard: [
    async ({ page, baseURL }, provide, testInfo) => {
      const resolvedBaseOrigin = new URL(baseURL ?? "http://localhost:3000").origin;
      await refreshAuthStatesIfExpiring(resolvedBaseOrigin, 420);
      const allowedExternalOrigins = getAllowedExternalOrigins();
      const beErrorCodes = loadBeErrorCodes();

      const expectedApiErrors: ExpectedApiErrorRule[] = [];
      let zeroApiCallsAllowed = false;
      let zeroApiCallsReason: string | undefined;

      const apiRecords: ApiResponseRecord[] = [];
      const pendingBodyReads: Promise<void>[] = [];
      const consoleErrors: string[] = [];
      const pageErrors: string[] = [];
      const externalRequestViolations: string[] = [];

      const serverLogStartOffset = getFileSizeSafe(NEXT_SERVER_LOG_PATH);

      const onRequest = (request: Request): void => {
        const url = request.url();
        if (!isAllowedRequestUrl(url, resolvedBaseOrigin, allowedExternalOrigins)) {
          externalRequestViolations.push(`${request.method()} ${url}`);
        }
      };

      const onResponse = (response: Response): void => {
        let parsed: URL;
        try {
          parsed = new URL(response.url());
        } catch {
          return;
        }

        if (!parsed.pathname.startsWith("/api/")) {
          return;
        }

        const record: ApiResponseRecord = {
          timestamp: Date.now(),
          method: response.request().method().toUpperCase(),
          url: response.url(),
          pathname: parsed.pathname,
          status: response.status(),
          code: null,
        };
        apiRecords.push(record);

        if (record.status >= 400) {
          const readPromise = response
            .text()
            .then((text) => {
              if (!text) return;
              try {
                const parsedBody: unknown = JSON.parse(text);
                record.code = extractErrorCode(parsedBody);
              } catch {
                // Non-JSON error body (e.g. Next.js HTML 404).
              }
            })
            .catch(() => {
              // Response body may be unavailable if the page navigated or closed.
            });
          pendingBodyReads.push(readPromise);
        }
      };

      const onConsole = (message: ConsoleMessage): void => {
        if (message.type() !== "error") return;
        const text = message.text();
        const locationUrl = message.location()?.url ?? "";
        const withLocation = locationUrl ? `${text} @ ${locationUrl}` : text;
        if (
          ALLOWED_CONSOLE.some(
            (rule) => rule.pattern.test(text) || rule.pattern.test(withLocation),
          )
        ) {
          return;
        }
        consoleErrors.push(text);
      };

      const onPageError = (error: Error): void => {
        pageErrors.push(error.stack || error.message || String(error));
      };

      page.on("request", onRequest);
      page.on("response", onResponse);
      page.on("console", onConsole);
      page.on("pageerror", onPageError);

      const controller: GuardController = {
        expectApiError(code: string, options?: ExpectApiErrorOptions) {
          expectedApiErrors.push({
            code,
            status: options?.status,
            pathPattern: options?.pathPattern,
          });
        },
        allowZeroApiCalls(reason?: string) {
          zeroApiCallsAllowed = true;
          zeroApiCallsReason = reason;
        },
        getApiRecords() {
          return apiRecords;
        },
      };

      let testBodyError: unknown;
      try {
        await provide(controller);
      } catch (err) {
        testBodyError = err;
      } finally {
        page.off("request", onRequest);
        page.off("response", onResponse);
        page.off("console", onConsole);
        page.off("pageerror", onPageError);
      }

      await Promise.allSettled(pendingBodyReads);
      // Give the webServer log wrapper a brief tick to flush trailing server lines.
      await new Promise((resolve) => setTimeout(resolve, 60));

      const violations: string[] = [];

      // 1 & 2. Evaluate /api/** responses (5xx, unexpected 4xx, unknown BE error codes).
      for (let i = 0; i < apiRecords.length; i += 1) {
        const rec = apiRecords[i];

        if (rec.status >= 400 && rec.code && beErrorCodes !== null && !beErrorCodes.has(rec.code)) {
          violations.push(
            `Unknown BE error code "${rec.code}" from ${rec.method} ${rec.pathname} (HTTP ${rec.status}) — not in e2e/.generated/be-error-codes.json.`,
          );
        }

        if (rec.status >= 500) {
          violations.push(
            `Server 5xx API response: ${rec.method} ${rec.pathname} -> ${rec.status}${rec.code ? ` (code: ${rec.code})` : ""}.`,
          );
          continue;
        }

        if (rec.status >= 400 && rec.status < 500) {
          const authRule = ALLOWED_AUTH_4XX.find(
            (rule) =>
              rule.method === rec.method &&
              rule.status === rec.status &&
              rule.pathPattern.test(rec.pathname),
          );
          if (authRule) {
            rec.allowedReason = `ALLOWED_AUTH_4XX: ${authRule.reason}`;
            continue;
          }

          if (rec.status === 401) {
            const followedByRefreshSuccess = apiRecords
              .slice(i + 1)
              .some(
                (next) =>
                  next.method === "POST" &&
                  REFRESH_PATH_PATTERN.test(next.pathname) &&
                  next.status >= 200 &&
                  next.status < 300,
              );
            if (followedByRefreshSuccess) {
              rec.allowedReason =
                "ALLOWED_AUTH_4XX: 401 immediately followed by a successful session refresh.";
              continue;
            }
          }

          const matchedExpected = expectedApiErrors.find(
            (rule) =>
              rec.code === rule.code &&
              (rule.status === undefined || rule.status === rec.status) &&
              (rule.pathPattern === undefined || rule.pathPattern.test(rec.pathname)),
          );
          if (matchedExpected) {
            rec.allowedReason = `expectApiError(${matchedExpected.code})`;
            continue;
          }

          violations.push(
            `Unexpected 4xx API response: ${rec.method} ${rec.pathname} -> ${rec.status}${rec.code ? ` (code: ${rec.code})` : ""}. Declare expected errors with expectApiError(code).`,
          );
        }
      }

      // 3. Console & page errors.
      for (const msg of consoleErrors) {
        violations.push(`Browser console.error: ${msg}`);
      }
      for (const err of pageErrors) {
        violations.push(`Uncaught pageerror: ${err}`);
      }

      // 4. External requests outside localhost:3000 + allowlist.
      for (const req of externalRequestViolations) {
        violations.push(`Disallowed external request outside ${resolvedBaseOrigin} allowlist: ${req}`);
      }

      // 5. Anti-false-pass: require >= 1 /api/** request unless explicitly opted out.
      if (!zeroApiCallsAllowed && apiRecords.length === 0) {
        violations.push(
          "Zero /api/** requests recorded during test (anti-false-pass: possible hidden mock). Call allowZeroApiCalls() explicitly for static-only pages.",
        );
      }

      // 6. Attach API request/response log to HTML report.
      await testInfo.attach("guard-api-log.json", {
        body: Buffer.from(
          JSON.stringify(
            {
              apiCallCount: apiRecords.length,
              zeroApiCallsAllowed,
              zeroApiCallsReason,
              beErrorCodesChecked: beErrorCodes !== null,
              records: apiRecords,
            },
            null,
            2,
          ),
          "utf8",
        ),
        contentType: "application/json",
      });

      // 7. Scan Next.js server log slice for errors during this test.
      const serverLogSlice = readLogSlice(NEXT_SERVER_LOG_PATH, serverLogStartOffset);
      const serverLogErrors = findServerLogErrors(serverLogSlice);
      if (serverLogErrors.length > 0) {
        await testInfo.attach("next-server-log-excerpt.txt", {
          body: Buffer.from(serverLogSlice, "utf8"),
          contentType: "text/plain",
        });
        violations.push(
          `Server log errors detected in test-results/next-server.log (${serverLogErrors.length} line(s)):\n  - ${serverLogErrors.slice(0, 5).join("\n  - ")}`,
        );
      }

      if (testBodyError) {
        throw testBodyError;
      }

      if (violations.length > 0) {
        throw new Error(
          `[guard] ${violations.length} violation(s) detected:\n${violations.map((v, idx) => `${idx + 1}. ${v}`).join("\n")}`,
        );
      }
    },
    { auto: true },
  ],

  expectApiError: async ({ guard }, provide) => {
    await provide((code, options) => guard.expectApiError(code, options));
  },

  allowZeroApiCalls: async ({ guard }, provide) => {
    await provide((reason) => guard.allowZeroApiCalls(reason));
  },
});

export { expect };
