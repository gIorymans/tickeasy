/** Error codes the web app reacts to. Codes follow the `<MODULE>_<REASON>` convention. */
export const API_ERROR_CODES = {
  unauthenticated: "AUTH_UNAUTHENTICATED",
  /** Gateway rejection when no valid bearer credential reaches a protected endpoint. */
  unauthorized: "ERR_UNAUTHORIZED",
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
  /** The seat map does not exist or belongs to another organization. */
  seatMapNotFound: "CATALOG_SEAT_MAP_NOT_FOUND",
  /** The id in the URL cannot be a seat map id (not an ObjectId). */
  seatMapIdInvalid: "CATALOG_SEAT_MAP_ID_INVALID",
  /** The template was selected by an event after the page loaded and can no longer be edited. */
  seatMapLocked: "CATALOG_SEAT_MAP_LOCKED",
  /** The session id in the URL does not exist. */
  sessionNotFound: "CATALOG_SESSION_NOT_FOUND",
  /**
   * The waiting room entry does not exist, has expired or belongs to another account; the buyer
   * rejoins at the back of the queue.
   */
  waitingRoomEntryExpired: "ERR_WAITING_ROOM_ENTRY_NOT_FOUND",
  /** The session id in the URL is not a valid id, so it cannot have a waiting room. */
  waitingRoomSessionInvalid: "ERR_WAITING_ROOM_SESSION_ID_INVALID",
  /** The gateway cannot reach the waiting room storage (Redis); worth retrying (503). */
  waitingRoomUnavailable: "ERR_WAITING_ROOM_UNAVAILABLE",
  /**
   * Booking step 1 opened without the waiting room admission the event requires; the buyer
   * joins the queue first.
   */
  admissionRequired: "GATEWAY_ADMISSION_REQUIRED",
  /** Hold: a picked seat was sold or held by another buyer meanwhile. `details[0]` names the seat. */
  seatUnavailable: "BOOKING_SEAT_UNAVAILABLE",
  /** Hold: a ticket class has fewer tickets left than requested. `details[0].remaining_quantity`. */
  ticketsSoldOut: "BOOKING_TICKETS_SOLD_OUT",
  /** Hold: tickets already bought plus this order exceed the per-account limit (rule 2.1). */
  accountLimitExceeded: "BOOKING_TICKET_LIMIT_EXCEEDED",
  /** Hold: the organizer paused sales; new holds are refused (event-management 3.1). */
  salePaused: "BOOKING_SALES_PAUSED",
  /** Hold: the selection leaves a single empty seat (rule 2.1, orphan seat check). */
  orphanSeat: "BOOKING_ORPHAN_SEAT",
  /** Hold: the account already holds tickets for this event. */
  activeReservationExists: "BOOKING_RESERVATION_ALREADY_ACTIVE",
  /** The hold expired or was released; its tickets are back on sale. */
  reservationNotFound: "BOOKING_RESERVATION_NOT_FOUND",
  /** Voucher: no voucher has this code (or it was never published). */
  voucherNotFound: "BOOKING_VOUCHER_NOT_FOUND",
  /** Organizer voucher: another voucher on the platform already uses this code. */
  orgVoucherCodeTaken: "ERR_VOUCHER_CODE_TAKEN",
  /** Organizer voucher: deleted, or belongs to another organization. */
  orgVoucherNotFound: "ERR_VOUCHER_NOT_FOUND",
  /** Organizer voucher: a ticket class id is not a Catalog id. */
  orgVoucherTicketTypeInvalid: "ERR_VOUCHER_TICKET_TYPE_INVALID",
  /** Organizer voucher: pause or activate refused (draft, expired or no uses left). */
  orgVoucherStatusTransitionInvalid: "ERR_VOUCHER_STATUS_TRANSITION_INVALID",
  /** Voucher: its validity starts later. `details[0].validFrom`. */
  voucherNotStarted: "BOOKING_VOUCHER_NOT_STARTED",
  /** Voucher: its validity ended. `details[0].validUntil`. */
  voucherExpired: "BOOKING_VOUCHER_EXPIRED",
  /** Voucher: every use of the code is taken (discount-promotion-business 3.1). */
  voucherUsageExhausted: "BOOKING_VOUCHER_EXHAUSTED",
  /** Voucher: this account already used the code as many times as allowed. */
  voucherAlreadyUsed: "BOOKING_VOUCHER_ACCOUNT_LIMIT_REACHED",
  /** Voucher: the organizer or platform paused the code. */
  voucherPaused: "BOOKING_VOUCHER_PAUSED",
  /** Voucher: the code has a bad format (3 to 50 letters, digits, `-` or `_`). */
  voucherCodeInvalid: "BOOKING_VOUCHER_CODE_INVALID",
  /** Voucher: the code belongs to another event. */
  voucherEventNotApplicable: "BOOKING_VOUCHER_EVENT_NOT_APPLICABLE",
  /** Voucher: the eligible tickets do not reach the minimum amount. `details[0].minOrderAmount`. */
  voucherMinOrderNotMet: "BOOKING_VOUCHER_MIN_ORDER_NOT_MET",
  /** Voucher: none of the held ticket classes is in the code's scope. */
  voucherClassNotEligible: "BOOKING_VOUCHER_TICKET_TYPE_NOT_APPLICABLE",
  /** Voucher: the organizer excluded tickets sold at an early-bird price (rule 3.2). */
  voucherNotCombinable: "BOOKING_VOUCHER_NOT_COMBINABLE",
  /** Order or voucher (409): the payable total would be 0 ₫, which Tickeasy does not support. */
  freeOrderUnsupported: "BOOKING_FREE_ORDER_UNSUPPORTED",
  /** Recipient: a field has a bad format. `details[]` lists the fields. */
  recipientInvalid: "BOOKING_RECIPIENT_INVALID",
  /** Recipient: the gateway names the bad field in the code itself, one field per refusal. */
  recipientNameInvalid: "BOOKING_RECIPIENT_NAME_INVALID",
  recipientEmailInvalid: "BOOKING_RECIPIENT_EMAIL_INVALID",
  recipientPhoneInvalid: "BOOKING_RECIPIENT_PHONE_INVALID",
  recipientIdentityInvalid: "BOOKING_RECIPIENT_IDENTITY_INVALID",
  recipientIdentityRequired: "BOOKING_RECIPIENT_IDENTITY_REQUIRED",
  /** The hold ran out of time or was released: a 409 that the UI treats like a missing hold. */
  reservationExpired: "BOOKING_RESERVATION_EXPIRED",
  reservationReleased: "BOOKING_RESERVATION_RELEASED",
  /**
   * Order (409): the total the gateway priced differs from `expectedPayableAmount`; no order was
   * created. `details[0].payableAmount` holds the current total.
   */
  priceChanged: "BOOKING_PRICE_CHANGED",
  /** Order: the event was cancelled; the hold is released and nothing was charged. */
  eventCancelled: "BOOKING_EVENT_CANCELLED",
  /** Order: the hold already became an order (a second key was used for the same hold). */
  reservationAlreadyOrdered: "BOOKING_RESERVATION_ALREADY_ORDERED",
  /** Payment session: the order is already paid, was cancelled, or its payment time ended. */
  orderAlreadyPaid: "BOOKING_ORDER_ALREADY_PAID",
  orderCancelled: "BOOKING_ORDER_CANCELLED",
  orderPaymentExpired: "BOOKING_ORDER_PAYMENT_EXPIRED",
  /** Order: no order with this id belongs to the account. */
  orderNotFound: "BOOKING_ORDER_NOT_FOUND",
  /** Cancellation: the order has no buyer cancellation yet. */
  cancellationNotFound: "BOOKING_CANCELLATION_NOT_FOUND",
  /**
   * Cancellation: the gateway judged the order not cancellable when the request arrived (policy,
   * time, a ticket scanned). `details[0].blocked_reason` when known.
   */
  cancellationRejected: "BOOKING_CANCELLATION_REJECTED",
  /** Cancellation: the order already has one, created with another idempotency key. */
  cancellationExists: "BOOKING_CANCELLATION_EXISTS",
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
  /** Ticket detail or QR credential: no ticket has this id (dynamic-qr-flow.md 1.1). */
  ticketNotFound: "TICKET_NOT_FOUND",
  /** Ticket detail or QR credential: the ticket belongs to another account (dynamic-qr-flow.md 1.1). */
  ticketAccessDenied: "TICKET_ACCESS_DENIED",
  checkinAccessDenied: "CHECKIN_ACCESS_DENIED",
  checkinSessionUnavailable: "CHECKIN_SESSION_UNAVAILABLE",
  checkinScanIdInvalid: "CHECKIN_SCAN_ID_INVALID",
  checkinBatchTooLarge: "CHECKIN_BATCH_TOO_LARGE",
  checkinTicketIdRequired: "CHECKIN_TICKET_ID_REQUIRED",
  ticketIdentityUnavailable: "TICKET_IDENTITY_UNAVAILABLE",
  ticketExportNotFound: "TICKET_EXPORT_NOT_FOUND",
  ticketExportStorageUnavailable: "TICKET_EXPORT_STORAGE_UNAVAILABLE",
  ticketExportFailed: "TICKET_EXPORT_FAILED",
  bookingTicketingUnavailable: "BOOKING_TICKETING_UNAVAILABLE",
  refundBatchNotFound: "BOOKING_REFUND_BATCH_NOT_FOUND",
  refundBatchItemNotFound: "BOOKING_REFUND_BATCH_ITEM_NOT_FOUND",
  refundItemNotRetryable: "BOOKING_REFUND_ITEM_NOT_RETRYABLE",
  settlementNotApprovable: "ANALYTICS_SETTLEMENT_NOT_APPROVABLE",
  settlementHasPendingRefunds: "ANALYTICS_SETTLEMENT_HAS_PENDING_REFUNDS",
  settlementPayoutNotAllowed: "ANALYTICS_SETTLEMENT_PAYOUT_NOT_ALLOWED",
  settlementPayoutExceedsDue: "ANALYTICS_SETTLEMENT_PAYOUT_EXCEEDS_DUE",
  settlementPayoutRefTaken: "ANALYTICS_SETTLEMENT_PAYOUT_REF_TAKEN",
  settlementHoldNotFound: "ANALYTICS_SETTLEMENT_HOLD_NOT_FOUND",
  settlementHoldAlreadyReleased: "ANALYTICS_SETTLEMENT_HOLD_ALREADY_RELEASED",
  settlementExportUnavailable: "ANALYTICS_SETTLEMENT_EXPORT_UNAVAILABLE",
  debtPaymentNotFound: "ANALYTICS_DEBT_PAYMENT_NOT_FOUND",
  debtPaymentNotPending: "ANALYTICS_DEBT_PAYMENT_NOT_PENDING",
  debtRejectReasonRequired: "ANALYTICS_DEBT_PAYMENT_REJECT_REASON_REQUIRED",
  analyticsBookingUnavailable: "ANALYTICS_BOOKING_UNAVAILABLE",
  analyticsCatalogUnavailable: "ANALYTICS_CATALOG_UNAVAILABLE",
  /** The settlement does not exist, belongs to another organization, or is not prepared yet. */
  settlementNotFound: "ANALYTICS_SETTLEMENT_NOT_FOUND",
  /** Debt payment: a transfer for this debt is still waiting for verification. */
  debtPaymentPending: "ANALYTICS_DEBT_PAYMENT_PENDING",
  /** Debt payment: the debt was paid in full after the page loaded. */
  debtAlreadyPaid: "ANALYTICS_DEBT_ALREADY_PAID",
  /** Debt payment: the amount must equal the remaining debt. */
  debtPaymentAmountMismatch: "ANALYTICS_DEBT_PAYMENT_AMOUNT_MISMATCH",
  /** Debt payment: the bank transaction reference was already reported. */
  debtPaymentBankRefTaken: "ANALYTICS_DEBT_PAYMENT_BANK_TRANS_REF_TAKEN",
  /** Debt payment: the proof is not a PNG, JPEG or PDF file, or is too large. */
  debtPaymentProofInvalid: "ANALYTICS_DEBT_PAYMENT_PROOF_INVALID",
  network: "CLIENT_NETWORK_ERROR",
  invalidResponse: "CLIENT_INVALID_RESPONSE",
  contractMismatch: "CLIENT_CONTRACT_MISMATCH",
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
