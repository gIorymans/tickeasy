/** Error codes the web app reacts to. Codes follow the `<MODULE>_<REASON>` convention. */
export const API_ERROR_CODES = {
  unauthenticated: "AUTH_UNAUTHENTICATED",
  /** Sign-in: no account with this email and password. */
  invalidCredentials: "AUTH_INVALID_CREDENTIALS",
  sessionExpired: "AUTH_SESSION_EXPIRED",
  sessionRevoked: "AUTH_SESSION_REVOKED",
  accountLocked: "AUTH_ACCOUNT_LOCKED",
  /** Sign-in: the account registered with email has not confirmed its email OTP yet (rule 2.1). */
  emailNotVerified: "AUTH_EMAIL_NOT_VERIFIED",
  /** Sign-in: the gateway saw bot signals and wants a CAPTCHA token with the next attempt (NFR06). */
  captchaRequired: "AUTH_CAPTCHA_REQUIRED",
  /** Sign-up: the email already belongs to an account (rule 2.1: one account per email). */
  emailTaken: "IDENTITY_EMAIL_TAKEN",
  /** The account was removed from the organization after the page loaded (rule 5.3). */
  orgMembershipRevoked: "ORG_MEMBERSHIP_REVOKED",
  /** The member's role changed after the page loaded (rule 5.3). */
  orgRoleChanged: "ORG_ROLE_CHANGED",
  /** An event manager opened an event they are not assigned to (rule 6.2). */
  orgEventForbidden: "ORG_EVENT_FORBIDDEN",
  eventNotFound: "CATALOG_EVENT_NOT_FOUND",
  /** The session id in the URL does not exist. */
  sessionNotFound: "CATALOG_SESSION_NOT_FOUND",
  /** The waiting room entry is gone (page closed or not polled for too long); the buyer rejoins. */
  waitingRoomEntryExpired: "GATEWAY_QUEUE_ENTRY_EXPIRED",
  /** Organizer application: the account already belongs to an organization (rule 3.1). */
  alreadyOrgMember: "IDENTITY_ALREADY_ORG_MEMBER",
  /** Organizer application: submitted or under review, or closed (rejected, expired). */
  applicationLocked: "IDENTITY_APPLICATION_LOCKED",
  /** Organizer application: tax code used by an active organization or a pending application. */
  taxCodeTaken: "IDENTITY_TAX_CODE_TAKEN",
  /** Organizer application: the phone must be verified by SMS code before submitting. */
  phoneNotVerified: "IDENTITY_PHONE_NOT_VERIFIED",
  /** Verification code wrong (or, for the SMS code, expired). `details[0].remaining_attempts` when known. */
  otpInvalid: "IDENTITY_OTP_INVALID",
  /** Email verification code past its validity; a new one must be sent. */
  otpExpired: "IDENTITY_OTP_EXPIRED",
  /** Too many wrong codes; the code is void and a new one must be sent. */
  otpAttemptsExceeded: "IDENTITY_OTP_ATTEMPTS_EXCEEDED",
  /** The account has no platform admin role (identity `platform_staff_roles`). */
  platformStaffRequired: "IDENTITY_PLATFORM_STAFF_REQUIRED",
  network: "CLIENT_NETWORK_ERROR",
  invalidResponse: "CLIENT_INVALID_RESPONSE",
} as const;

/** Raised for any non-2xx gateway response or transport failure. */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  readonly details: unknown[];

  constructor(code: string, message: string, status: number, details: unknown[] = []) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
