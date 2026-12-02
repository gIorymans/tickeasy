/** Base URL of the API Gateway, the single entry point for buyer requests. */
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "";

/**
 * Mock mode is on until a gateway URL is configured, so screens can be built
 * before the backend endpoints exist.
 */
export const IS_MOCK_API =
  process.env.NEXT_PUBLIC_API_MOCK === "true" || API_BASE_URL === "";

/**
 * Access token sent as `Authorization: Bearer` in development only, while Identity cannot sign in
 * yet. Written to `.env.local` by `node scripts/dev-access-token.mjs`; the gateway reads the header
 * before the session cookie, so the mock session cookie does not get in the way.
 */
export const DEV_ACCESS_TOKEN =
  process.env.NODE_ENV === "development" ? (process.env.NEXT_PUBLIC_DEV_ACCESS_TOKEN ?? "") : "";

/** Features whose backend exists and can be switched to the gateway on their own. */
export type LiveFeature = "vouchers";

/** Business areas that call the real gateway while the rest of the app stays in mock mode. */
export type ApiDomain =
  | "categories"
  | "seat-maps"
  | "org-events"
  | "public-events"
  | "vouchers"
  /** "Vé của tôi", ticket detail and QR credential (Ticketing). */
  | "tickets"
  /** Buyer order history and detail (Booking, read only). */
  | "orders"
  /** Booking step 1: booking context, seats and the hold (Booking). */
  | "booking"
  /** Booking step 2: priced checkout of a hold, recipient and voucher (Booking). */
  | "checkout"
  /** Booking step 3 and the payment result: order, payment session and order polling (Booking). */
  | "payment"
  /** Buyer in-app inbox and the ticket email resend (Notification). */
  | "notifications"
  /** Organizer broadcasts of one event (Notification). */
  | "broadcasts"
  /** Platform admin: organizations list, detail and actions (Identity). */
  | "admin-organizations"
  /** Platform admin: accounts list, detail, lock and unlock (Identity). */
  | "admin-accounts"
  /** Platform admin: event approval queue, detail and decisions (Catalog). */
  | "admin-event-reviews"
  /** Platform admin: dashboard figures, GMV line and top events (Analytics). */
  | "admin-dashboard"
  /** Platform admin: settlements (Analytics). */
  | "admin-settlements"
  /** Platform admin: organizer debts and the transfers reported on them (Analytics). */
  | "admin-debts"
  /** Platform admin: refund batches. */
  | "admin-refund-batches"
  /** Platform admin: default fee rate and organization or event overrides (Catalog). */
  | "admin-fee-rates"
  /** Buyer ticket cancellation. */
  | "cancellations"
  /** Organizer attendee list and export. */
  | "org-attendees"
  /** Organizer event reports. */
  | "org-reports";

const REAL_API_DOMAINS = new Set((process.env.NEXT_PUBLIC_API_REAL_DOMAINS ?? "").split(",").map((domain) => domain.trim()));

/**
 * Per-domain switch for moving to the real API piece by piece. Without a global mock it is always
 * false, so the switch and its env key can be deleted once every domain has a backend.
 */
export function isMockApiDomain(domain: ApiDomain): boolean {
  return IS_MOCK_API && (API_BASE_URL === "" || !REAL_API_DOMAINS.has(domain));
}

export const API_PATHS = {
  currentAccount: "/api/v1/accounts/me",
  /** `POST` signs in with email and password; `DELETE ${currentSession}` signs out. */
  sessions: "/api/v1/sessions",
  currentSession: "/api/v1/sessions/current",
  /**
   * Sign-up, email OTP, password reset and Google sign-in (business rule 2.1). Not yet specified in
   * docs/03-architecture; served by mocks until the gateway contract exists.
   * The same-origin OAuth start route requests `GET ${googleAuthorization}`, then the server-side
   * callback exchanges a one-time code and stores the resulting session in HttpOnly cookies.
   */
  registrations: "/api/v1/registrations",
  emailVerifications: "/api/v1/email-verifications",
  emailVerificationsConfirm: "/api/v1/email-verifications/confirm",
  passwordResets: "/api/v1/password-resets",
  passwordResetsConfirm: "/api/v1/password-resets/confirm",
  googleAuthorization: "/api/v1/oauth/google/authorization",
  notifications: "/api/v1/notifications",
  /** List endpoint; one event is read at `${events}/{slug}`. */
  events: "/api/v1/events",
  eventSuggestions: "/api/v1/events/suggestions",
  categories: "/api/v1/categories",
  cities: "/api/v1/cities",
  /**
   * Virtual waiting room served by the gateway itself (ticket-reservation-flow.md 1.1 and 2.1).
   * `POST` with `{ sessionId }` joins the queue (idempotent per account and session while the entry
   * waits or holds a valid pass); `${waitingRoomEntries}/{entryId}` reads one entry and
   * `${waitingRoomEntries}/{entryId}/events` streams its updates over SSE. Once admitted, the pass
   * is sent as `X-Queue-Pass` on booking step 1.
   */
  waitingRoomEntries: "/api/v1/waiting-room-entries",
  /**
   * Admin waiting room of one session: `GET ${adminWaitingRoomSessions}/{sessionId}` reads its mode and
   * state, `POST .../toggle` with `{ mode }` changes the mode.
   */
  adminWaitingRoomSessions: "/api/v1/admin/waiting-room/sessions",
  /**
   * Booking step 1 (FR22, FR23). Not yet specified in docs/03-architecture; served by mocks until
   * the gateway contract exists. Per session: `${eventSessions}/{id}/booking-context` and
   * `${eventSessions}/{id}/seats?zone_id=`. A hold is created with `POST ${reservations}`, read at
   * `${reservations}/{id}` and released early with `DELETE ${reservations}/{id}`.
   * Step 2 (FR23, FR24): `GET ${reservations}/{id}/checkout` prices the hold,
   * `PUT|DELETE ${reservations}/{id}/voucher` applies or removes its single voucher and
   * `PUT ${reservations}/{id}/recipient` saves the ticket recipient.
   */
  eventSessions: "/api/v1/event-sessions",
  reservations: "/api/v1/reservations",
  /**
   * Booking step 3 (FR25). Not yet specified in docs/03-architecture; served by mocks until the
   * gateway contract exists. `GET ${paymentMethods}` lists the payment methods;
   * `POST ${orders}` with an `Idempotency-Key` header turns the hold into an order and opens its
   * payment transaction.
   * Payment result (TASK 10): `GET ${orders}/{id}` reads the order, its latest payment transaction
   * and the hold it still keeps. MoMo sends the browser back to the result page
   * (`paymentResultPath`), whose redirect parameters are never trusted.
   */
  paymentMethods: "/api/v1/payment-methods",
  /**
   * Buyer cancellation of a whole order (buyer-order-cancellation-flow.md 6):
   * `GET ${orders}/{id}/cancellation-quote` tells whether the order can be cancelled now and how much
   * would be refunded; `POST ${orders}/{id}/cancellations` with an `Idempotency-Key` header creates
   * the cancellation; `GET ${orders}/{id}/cancellation` reads its state and the refund.
   */
  orders: "/api/v1/orders",
  /**
   * "Vé của tôi" (FR26). Not yet specified in docs/03-architecture; served by mocks until the
   * gateway contract exists. `GET ${myTickets}?timeframe=upcoming` answers every ticket of a session
   * not over yet; `timeframe=past&page=&page_size=` pages through the others, newest first.
   */
  myTickets: "/api/v1/accounts/me/tickets",
  /**
   * QR credential of one ticket: `GET ${tickets}/{ticketId}/qr-credential` (dynamic-qr-flow.md 1.1).
   * Ticket detail (TASK 12): `GET ${tickets}/{ticketId}`, not yet specified in docs/03-architecture;
   * served by mocks until the gateway contract exists.
   */
  tickets: "/api/v1/tickets",
  /**
   * Organization workspace. Not yet specified in docs/03-architecture; served by mocks until
   * the gateway contract exists. One event is read at `${orgEvents}/{eventId}`.
   */
  currentMembership: "/api/v1/memberships/current",
  orgEvents: "/api/v1/organizations/current/events",
  /** Seat-map templates of the organization in the access token; one is read at `${orgSeatMaps}/{id}`. */
  orgSeatMaps: "/api/v1/organizations/current/seat-maps",
  /** Analytics settlements of the current organization; one is read at `${orgSettlements}/{id}` and its lines at `/statement`. */
  orgSettlements: "/api/v1/organizations/current/settlements",
  /** Analytics debts of the current organization; transfers are reported at `${orgDebts}/{id}/payments` (multipart). */
  orgDebts: "/api/v1/organizations/current/debts",
  /**
   * Organizer registration (business rules 3.1-3.4). Not yet specified in docs/03-architecture;
   * served by mocks until the gateway contract exists.
   */
  organizerApplication: "/api/v1/organizer-applications/current",
  organizerApplicationSubmit: "/api/v1/organizer-applications/current/submit",
  organizerApplications: "/api/v1/organizer-applications",
  organizerDocuments: "/api/v1/organizer-applications/documents",
  organizerContract: "/api/v1/organizer-contracts/current",
  banks: "/api/v1/banks",
  phoneVerification: "/api/v1/accounts/me/phone/verification",
  phoneVerificationConfirm: "/api/v1/accounts/me/phone/verification/confirm",
  /**
   * Platform admin area. Not yet specified in docs/03-architecture; served by mocks until the
   * gateway contract exists. The staff record answers 403 `IDENTITY_PLATFORM_STAFF_REQUIRED` for
   * accounts without a platform role (identity `platform_staff_roles`).
   */
  currentPlatformStaff: "/api/v1/platform-staff/me",
  adminQueueCounts: "/api/v1/admin/queue-counts",
  adminSearch: "/api/v1/admin/search",
  adminSystemParameters: "/api/v1/admin/system-parameters",
  adminOrganizerApplications: "/api/v1/admin/organizer-applications",
  /** Identity review of legal and payout change requests of active organizations. */
  adminLegalChanges: "/api/v1/admin/organization-change-requests",
  adminEventReviews: "/api/v1/admin/event-reviews",
  /** Catalog approval queue: `GET` lists, `${adminEventSubmissions}/{eventId}` reads; `POST .../claim|release|approve|reject` decide. */
  adminEventSubmissions: "/api/v1/admin/event-submissions",
  /** Catalog event review queue counts (submissions + change requests + SLA business days). */
  adminEventReviewCounts: "/api/v1/admin/event-review-counts",
  adminAuditLogs: "/api/v1/admin/audit-logs",
  /**
   * Approved organizations (Identity). `GET ?status=&q=&orgType=&sort=&page=&size=` pages the list,
   * `${adminOrganizations}/{id}` reads one; `POST .../suspend|reactivate|content-removals` and
   * `PUT .../representative` act on it.
   */
  adminOrganizations: "/api/v1/admin/organizations",
  /** Accounts (Identity). `GET ?status=&q=&sort=&page=&size=`, `${adminAccounts}/{id}`, `POST .../lock|unlock`. */
  adminAccounts: "/api/v1/admin/accounts",
  /** Analytics dashboard: `${adminDashboard}/summary|gmv|top-events?from=&to=` (yyyy-MM-dd). */
  adminDashboard: "/api/v1/admin/dashboard",
  /**
   * Analytics settlements: `GET ?status=&orgId=&eventId=&keyword=&page=&size=&sort=`, `${adminSettlements}/{id}`,
   * `POST .../approve|holds|payouts|notes`, `DELETE .../holds/{holdId}`.
   */
  adminSettlements: "/api/v1/admin/settlements",
  /** Analytics debts: `GET ?status=&orgId=&eventId=`, `${adminDebts}/{id}`, `POST .../payments` (multipart). */
  adminDebts: "/api/v1/admin/debts",
  /** Transfers reported on a debt: `POST ${adminDebtPayments}/{paymentId}/verify|rejections`. */
  adminDebtPayments: "/api/v1/admin/debt-payments",
  /** Catalog fee rates: `${adminFeeRates}/default` (`GET`, `PUT`) and `${adminFeeRates}/overrides` (`GET`, `POST`, `PUT|DELETE /{id}`). */
  adminFeeRates: "/api/v1/admin/fee-rates",
  /**
   * Platform vouchers on Booking (TASK 17). `GET ?status=&keyword=&page=&size=&sortBy=&sortDirection=`
   * pages the list; `${adminVouchers}/{id}` is read with `GET` and changed with `PATCH`;
   * `POST ${adminVouchers}/{id}/pause|activate` changes its state; `GET ${adminVouchers}/{id}/usages`
   * pages the orders that used it.
   */
  adminVouchers: "/api/v1/admin/vouchers",
  adminDocumentViews: "/api/v1/admin/document-views",
  /**
   * Home page categories (TASK 15). `GET` lists all, `POST` creates, `PATCH ${adminCategories}/{id}`
   * changes name, slug or `active`, `PUT ${adminCategories}/order` saves the full order.
   */
  adminCategories: "/api/v1/admin/categories",
  /**
   * Pinned home page events (TASK 16). `GET` lists them, `POST { eventId }` pins,
   * `DELETE ${adminFeaturedEvents}/{eventId}` unpins, `PUT ${adminFeaturedEvents}/order` reorders.
   */
  adminFeaturedEvents: "/api/v1/admin/featured-events",
  /**
   * Organizer refund requests (organizer-refund-request-flow.md) on Catalog. `GET ?status=&page=&size=`
   * pages the queue, `${adminRefundRequests}/{id}` reads one, `POST .../approve` and
   * `POST .../rejections` decide it. The organizer side lives under `${orgEvents}/{eventId}`.
   */
  adminRefundRequests: "/api/v1/admin/refund-requests",
  adminDashboardSummary: "/api/v1/admin/dashboard/summary",
  adminDashboardGmv: "/api/v1/admin/dashboard/gmv",
  adminDashboardTopEvents: "/api/v1/admin/dashboard/top-events",
  adminSettlementExports: "/api/v1/admin/settlement-exports",
  adminRefundBatches: "/api/v1/admin/refund-batches",
  /** Fee rates and overrides (API 24-29). */
  adminFeeRatesDefault: "/api/v1/admin/fee-rates/default",
  adminFeeRateOverrides: "/api/v1/admin/fee-rates/overrides",
  adminFeeRateOverride: (overrideId: string) => `/api/v1/admin/fee-rates/overrides/${encodeURIComponent(overrideId)}`,
  /** Fee rate change history (b4): `GET ?scope=&targetId=&page=&size=`, newest first. */
  adminFeeRateHistory: "/api/v1/admin/fee-rates/history",
  /**
   * Event submissions for approval (API 1-9). `adminEventSubmissions` is the queue built in
   * `admin-event-submission-service`; `${adminEventSubmission}/{eventId}` reads one submission.
   */
  eventSubmissions: (eventId: string) => `/api/v1/organizations/current/events/${encodeURIComponent(eventId)}/submissions`,
  eventSubmissionsCurrent: (eventId: string) => `/api/v1/organizations/current/events/${encodeURIComponent(eventId)}/submissions/current`,
  adminEventSubmission: (eventId: string) => `/api/v1/admin/event-submissions/${encodeURIComponent(eventId)}`,
  /**
   * Event change requests (API 10-18). Organizers submit and cancel their own; admins list the queue
   * and claim, approve or reject one.
   */
  eventChangeRequests: (eventId: string) => `/api/v1/organizations/current/events/${encodeURIComponent(eventId)}/change-requests`,
  eventChangeRequest: (eventId: string, requestId: string) => `/api/v1/organizations/current/events/${encodeURIComponent(eventId)}/change-requests/${encodeURIComponent(requestId)}`,
  adminEventChangeRequests: "/api/v1/admin/event-change-requests",
  adminEventChangeRequest: (requestId: string) => `/api/v1/admin/event-change-requests/${encodeURIComponent(requestId)}`,
  /**
   * Catalog admin event list: `GET ?q=&orgId=&status=&page=&size=` newest first, each row carrying
   * the frozen fee rate (`feeRateBp`, `feeSource`, `feeLockedAt`) once the event was approved.
   */
  adminEvents: "/api/v1/admin/events",
  /** Sales pause and content moderation (API 19-23). */
  orgEventSalesPause: (eventId: string) => `/api/v1/organizations/current/events/${encodeURIComponent(eventId)}/sales-pause`,
  adminEventSalesPause: (eventId: string) => `/api/v1/admin/events/${encodeURIComponent(eventId)}/sales-pause`,
  adminEventContentRemovals: (eventId: string) => `/api/v1/admin/events/${encodeURIComponent(eventId)}/content-removals`,
} as const;

/** How often the unread notification badge is refreshed. */
export const UNREAD_COUNT_REFRESH_MS = 60_000;

/** Featured posters shown on the home page strip. */
export const FEATURED_EVENTS_LIMIT = 10;

/** Upcoming events previewed under each category on the home page. */
export const CATEGORY_PREVIEW_LIMIT = 3;

/** Upcoming events loaded per "Show more" step on the home page. */
export const UPCOMING_EVENTS_PAGE_SIZE = 10;

/** How often the pending counts of the admin review queues are refreshed. */
export const ADMIN_QUEUE_COUNTS_REFRESH_MS = 60_000;

/**
 * How often the gateway pushes the waiting room position over SSE (`WAITING_ROOM_EVENT_INTERVAL`
 * on the gateway); the mock pushes at the same pace.
 */
export const WAITING_ROOM_UPDATE_MS = 5_000;

/** Longest pause between reconnect attempts while the waiting room cannot reach the gateway. */
export const WAITING_ROOM_RETRY_MAX_DELAY_MS = 10_000;

/** Reconnect attempts (about 5 minutes) before the waiting room asks the buyer to retry. */
export const WAITING_ROOM_MAX_RETRIES = 30;

/**
 * How often the seats of the open zone are refreshed, so seats other buyers just held turn grey.
 * Polling until the realtime channel is decided (techstack.md: SSE or WebSocket).
 */
export const BOOKING_SEAT_POLL_MS = 5_000;

/** The hold timer turns red below this many milliseconds (DESIGN.md `hold-timer-urgent`). */
export const HOLD_URGENT_MS = 60_000;

/** Remaining hold times announced to screen readers (DESIGN.md Accessibility): 5 and 1 minutes. */
export const HOLD_ANNOUNCE_MARKS_MS: readonly number[] = [5 * 60_000, 60_000];

/** How often the result page asks the gateway for the order while waiting for MoMo's answer. */
export const PAYMENT_RESULT_POLL_MS = 3_000;

/** Slower polling once the page stopped waiting, so a late answer still shows up. */
export const PAYMENT_RESULT_SLOW_POLL_MS = 15_000;

/**
 * How long the result page shows "Đang xác nhận thanh toán với MoMo" before saying the order is
 * still being processed: the end of the gateway's 2 to 3 minute grace period
 * (booking-reservation-business 3.1). It never reports a failure before the gateway does.
 */
export const PAYMENT_CONFIRM_TIMEOUT_MS = 3 * 60_000;

/** Check-in QR codes open this long before the session starts (booking-reservation-business 3.1). */
export const QR_OPEN_LEAD_MS = 24 * 60 * 60_000;

/** Past tickets loaded per "Xem thêm" step on "Vé của tôi". */
export const PAST_TICKETS_PAGE_SIZE = 10;

/** How often "Vé của tôi" reads the upcoming tickets again while it stays open. */
export const MY_TICKETS_REFRESH_MS = 5 * 60_000;

/**
 * How often the ticket detail asks the gateway for the QR state again while it stays open, so the
 * code stops showing as soon as the ticket is scanned or voided (dynamic-qr-flow.md 1.2).
 */
export const QR_CREDENTIAL_REFRESH_MS = 60_000;

/**
 * How often the cancellation screen reads the quote again while it stays open, so a tier that ends
 * meanwhile shows its new rate before the buyer confirms.
 */
export const CANCELLATION_QUOTE_REFRESH_MS = 60_000;

/**
 * How often the cancellation screen asks the gateway for the refund while MoMo has not answered
 * (cancellation `PENDING` or `PROCESSING`, buyer-order-cancellation-flow.md 1.3).
 */
export const CANCELLATION_POLL_MS = 4_000;

/** Step length of the dynamic QR code when the credential does not say (dynamic-qr-flow.md 1.1). */
export const QR_DEFAULT_STEP_SECONDS = 30;

export const ATTENDEE_EXPORT_POLL_MS = 1_500;

export const ATTENDEE_EXPORT_TIMEOUT_MS = 60_000;
