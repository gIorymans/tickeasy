import assert from "node:assert/strict";

// 1. Test normalizeTargetPath
function normalizeTargetPath(pathSegments) {
  const rawPath = Array.isArray(pathSegments) ? pathSegments.join("/") : pathSegments;
  let clean = rawPath.trim().replace(/^\/+/, "");

  if (clean.startsWith("api/identity/")) {
    clean = clean.slice("api/identity/".length);
  }
  if (!clean.startsWith("api/v1/")) {
    if (clean.startsWith("api/")) {
      clean = clean.slice("api/".length);
    }
    clean = `api/v1/${clean}`;
  }

  return `/${clean}`;
}

assert.equal(normalizeTargetPath(["sessions"]), "/api/v1/sessions");
assert.equal(normalizeTargetPath("sessions"), "/api/v1/sessions");
assert.equal(normalizeTargetPath("/api/v1/sessions"), "/api/v1/sessions");
assert.equal(normalizeTargetPath("/api/identity/sessions"), "/api/v1/sessions");
assert.equal(normalizeTargetPath(["accounts", "me"]), "/api/v1/accounts/me");
assert.equal(normalizeTargetPath(["api", "v1", "accounts", "me"]), "/api/v1/accounts/me");
assert.equal(normalizeTargetPath(["organizations", "current", "members"]), "/api/v1/organizations/current/members");
assert.equal(normalizeTargetPath(["organizations", "current", "documents"]), "/api/v1/organizations/current/documents");
assert.equal(normalizeTargetPath(["organizations", "current", "representative-transfers", "pending"]), "/api/v1/organizations/current/representative-transfers/pending");
console.log("✔ normalizeTargetPath passed");

// 2. Test normalizeIdentityBffPath
function normalizeIdentityBffPath(path) {
  const [pathname, search] = path.trim().split("?");
  let clean = pathname.replace(/^\/+/, "");

  if (clean.startsWith("api/identity/")) {
    clean = clean.slice("api/identity/".length);
  } else if (clean.startsWith("api/v1/")) {
    clean = clean.slice("api/v1/".length);
  }

  const queryPart = search ? `?${search}` : "";
  return `/api/identity/${clean}${queryPart}`;
}

assert.equal(normalizeIdentityBffPath("/sessions"), "/api/identity/sessions");
assert.equal(normalizeIdentityBffPath("sessions"), "/api/identity/sessions");
assert.equal(normalizeIdentityBffPath("/api/v1/sessions"), "/api/identity/sessions");
assert.equal(normalizeIdentityBffPath("/api/identity/sessions"), "/api/identity/sessions");
assert.equal(normalizeIdentityBffPath("/api/v1/accounts/me?details=true"), "/api/identity/accounts/me?details=true");
assert.equal(normalizeIdentityBffPath("/api/v1/organizations/current/members"), "/api/identity/organizations/current/members");
assert.equal(normalizeIdentityBffPath("/api/v1/organizations/current/documents?documentType=LOGO"), "/api/identity/organizations/current/documents?documentType=LOGO");
assert.equal(normalizeIdentityBffPath("/api/v1/organizations/current/representative-transfers/pending"), "/api/identity/organizations/current/representative-transfers/pending");
console.log("✔ normalizeIdentityBffPath passed");

// 3. Test Cookie Options
const DEFAULT_SESSION_MAX_AGE_SECONDS = 15 * 60;
const DEFAULT_REFRESH_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

function getSessionCookieOptions(expiresInSeconds = DEFAULT_SESSION_MAX_AGE_SECONDS) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: expiresInSeconds,
    priority: "high",
  };
}

function getRefreshCookieOptions(maxAgeSeconds = DEFAULT_REFRESH_MAX_AGE_SECONDS) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/identity",
    maxAge: maxAgeSeconds,
    priority: "high",
  };
}

function getClearSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    priority: "high",
  };
}

function getClearRefreshCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/api/identity",
    maxAge: 0,
    priority: "high",
  };
}

const sessionOpt = getSessionCookieOptions(900);
assert.equal(sessionOpt.httpOnly, true);
assert.equal(sessionOpt.sameSite, "lax");
assert.equal(sessionOpt.path, "/");
assert.equal(sessionOpt.maxAge, 900);

const refreshOpt = getRefreshCookieOptions(604800);
assert.equal(refreshOpt.httpOnly, true);
assert.equal(refreshOpt.sameSite, "strict");
assert.equal(refreshOpt.path, "/api/identity");
assert.equal(refreshOpt.maxAge, 604800);

const clearSessionOpt = getClearSessionCookieOptions();
assert.equal(clearSessionOpt.maxAge, 0);
assert.equal(clearSessionOpt.path, "/");

const clearRefreshOpt = getClearRefreshCookieOptions();
assert.equal(clearRefreshOpt.maxAge, 0);
assert.equal(clearRefreshOpt.path, "/api/identity");
console.log("✔ Cookie options passed");

// 4. Test CSRF boundary logic
const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function isCsrfSafeMock(method, headers, host = "localhost:3000") {
  if (SAFE_METHODS.has(method)) return true;

  if (headers["sec-fetch-site"] === "cross-site") return false;
  if (headers["x-tickeasy-client"] === "web" || headers["x-requested-with"]) return true;

  const origin = headers["origin"];
  if (origin) {
    try {
      const u = new URL(origin);
      if (u.host === host) return true;
      if (LOOPBACK_HOSTS.has(u.hostname) && LOOPBACK_HOSTS.has(host.split(":")[0])) return true;
      return false;
    } catch {
      return false;
    }
  }

  const referer = headers["referer"];
  if (referer) {
    try {
      const u = new URL(referer);
      if (u.host === host) return true;
      if (LOOPBACK_HOSTS.has(u.hostname) && LOOPBACK_HOSTS.has(host.split(":")[0])) return true;
      return false;
    } catch {
      return false;
    }
  }

  return false;
}

assert.equal(isCsrfSafeMock("GET", {}), true);
assert.equal(isCsrfSafeMock("POST", { "sec-fetch-site": "cross-site" }), false);
assert.equal(isCsrfSafeMock("POST", { "x-tickeasy-client": "web" }), true);
assert.equal(isCsrfSafeMock("POST", { origin: "http://localhost:3000" }, "localhost:3000"), true);
assert.equal(isCsrfSafeMock("POST", { origin: "https://evil.com" }, "localhost:3000"), false);
assert.equal(isCsrfSafeMock("DELETE", { referer: "http://localhost:3000/settings" }, "localhost:3000"), true);
assert.equal(isCsrfSafeMock("PATCH", {}), false);
console.log("✔ CSRF boundary logic passed");

// 5. Test Single-Flight Refresh Mutex
const inFlightRefreshes = new Map();
let fetchCount = 0;

async function mockExecuteRefresh(refreshToken) {
  fetchCount++;
  // simulate network latency
  await new Promise((r) => setTimeout(r, 50));
  return {
    accessToken: `access-token-for-${refreshToken}-${fetchCount}`,
    refreshToken: `new-refresh-token-for-${refreshToken}`,
    expiresIn: 900,
  };
}

async function singleFlightRefresh(refreshToken) {
  let existing = inFlightRefreshes.get(refreshToken);
  if (!existing) {
    existing = mockExecuteRefresh(refreshToken).finally(() => {
      inFlightRefreshes.delete(refreshToken);
    });
    inFlightRefreshes.set(refreshToken, existing);
  }
  return existing;
}

// Fire 5 concurrent refresh calls for the same token
const token = "shared-refresh-token-123";
const results = await Promise.all([
  singleFlightRefresh(token),
  singleFlightRefresh(token),
  singleFlightRefresh(token),
  singleFlightRefresh(token),
  singleFlightRefresh(token),
]);

assert.equal(fetchCount, 1, "Expected only 1 execution despite 5 concurrent requests!");
for (let i = 1; i < results.length; i++) {
  assert.deepEqual(results[i], results[0]);
}
console.log("✔ Single-Flight Refresh Mutex passed: 5 concurrent callers deduplicated to 1 execution");

// 6. Test flat ApiResponse mapping & error handling
function parseFlatApiResponse(responseStatus, body) {
  if (responseStatus === 204) {
    return { success: true, data: null };
  }
  if (responseStatus >= 400) {
    const code = body?.code ?? body?.error?.code ?? "CLIENT_INVALID_RESPONSE";
    const message = body?.message ?? body?.error?.message ?? "Error";
    const error = new Error(message);
    error.code = code;
    error.status = responseStatus;
    throw error;
  }
  if (body && typeof body === "object" && "data" in body) {
    return {
      success: body.success ?? true,
      code: body.code ?? null,
      message: body.message ?? null,
      data: body.data,
    };
  }
  return { success: true, data: body };
}

// Success envelope
const successEnvelope = {
  success: true,
  code: "SUCCESS",
  message: "Operation completed",
  data: { id: "acc-123", email: "user@example.com" },
};
const parsedSuccess = parseFlatApiResponse(200, successEnvelope);
assert.equal(parsedSuccess.success, true);
assert.equal(parsedSuccess.data.id, "acc-123");

// Error envelope
const errorEnvelope = {
  success: false,
  status: 401,
  code: "AUTH_INVALID_CREDENTIALS",
  message: "Invalid email or password",
};
assert.throws(
  () => parseFlatApiResponse(401, errorEnvelope),
  (err) => err.code === "AUTH_INVALID_CREDENTIALS" && err.status === 401,
);
console.log("✔ Flat ApiResponse adapter & error parsing passed");

// 7. Public auth failures must not refresh an older browser session
function canRefreshRequest(targetPath) {
  return !(
    targetPath === "/api/v1/sessions" ||
    targetPath === "/api/v1/sessions/current/refresh" ||
    targetPath.startsWith("/api/v1/email-verifications") ||
    targetPath.startsWith("/api/v1/oauth/google") ||
    targetPath.startsWith("/api/v1/password-resets") ||
    targetPath === "/api/v1/registrations"
  );
}

assert.equal(canRefreshRequest("/api/v1/sessions"), false);
assert.equal(canRefreshRequest("/api/v1/password-resets"), false);
assert.equal(canRefreshRequest("/api/v1/accounts/me"), true);
console.log("✔ Refresh retry boundary passed");

function refreshFailureResponse(code) {
  const accountLocked = code === "AUTH_ACCOUNT_LOCKED";
  return {
    status: accountLocked ? 403 : 401,
    code: accountLocked ? "AUTH_ACCOUNT_LOCKED" : "AUTH_SESSION_EXPIRED",
  };
}

assert.deepEqual(refreshFailureResponse("AUTH_ACCOUNT_LOCKED"), {
  status: 403,
  code: "AUTH_ACCOUNT_LOCKED",
});
assert.deepEqual(refreshFailureResponse("AUTH_REFRESH_TOKEN_INVALID"), {
  status: 401,
  code: "AUTH_SESSION_EXPIRED",
});
console.log("✔ Refresh failure reason mapping passed");

// 8. Identity camelCase account payload maps to the existing UI account model
function toIdentityAccount(dto) {
  return {
    id: dto.id,
    email: dto.email,
    displayName: dto.displayName,
    fullName: dto.fullName,
    avatarUrl: dto.avatarUrl,
    phone: dto.phone,
  };
}

const account = toIdentityAccount({
  id: "account-123",
  email: "user@example.com",
  displayName: "Nguyễn An",
  fullName: "Nguyễn Văn An",
  avatarUrl: null,
  phone: "0901234567",
});
assert.equal(account.displayName, "Nguyễn An");
assert.equal(account.fullName, "Nguyễn Văn An");
assert.equal(account.avatarUrl, null);
console.log("✔ Identity account mapping passed");

console.log("\nALL TESTS PASSED SUCCESSFULLY! 🚀");
