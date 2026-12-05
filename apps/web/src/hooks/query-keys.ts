/** React Query keys shared by hooks that read or invalidate the same data. */
export const QUERY_KEYS = {
  session: ["session"] as const,
  /** Prefix of every organization workspace query, invalidated together on a membership change. */
  org: ["org"] as const,
  orgMembership: ["org", "membership"] as const,
  orgEventList: (locale: string, membershipId: string, role: string) =>
    ["org", "event-list", locale, membershipId, role] as const,
  orgEvent: (eventId: string, locale: string) => ["org", "events", eventId, locale] as const,
  orgEventSubmission: (eventId: string) => ["org", "events", eventId, "submissions", "current"] as const,
  orgEventSubmissionsPrefix: (eventId: string) => ["org", "events", eventId, "submissions"] as const,
  /** Prefix of every platform admin query. */
  admin: ["admin"] as const,
  adminStaff: ["admin", "staff"] as const,
  adminQueueCounts: ["admin", "queue-counts"] as const,
  adminInboxOrganizers: ["admin", "inbox", "organizers"] as const,
  adminInboxEvents: ["admin", "inbox", "events"] as const,
  adminInboxSettlements: ["admin", "inbox", "settlements"] as const,
  adminSearch: (term: string) => ["admin", "search", term] as const,
  adminSystemParameters: ["admin", "system-parameters"] as const,
  adminCatalogSystemParameters: ["admin", "catalog", "system-parameters"] as const,
  /** @param queryKey serialized list query */
  adminApplications: (queryKey: string) => ["admin", "organizer-applications", queryKey] as const,
  /** Tab counts share the list prefix so a decision refreshes both. */
  adminApplicationCounts: (queryKey: string) => ["admin", "organizer-applications", "counts", queryKey] as const,
  adminApplication: (id: string) => ["admin", "organizer-application", id] as const,
  /** Inbox table of open applications and legal changes; shares the list prefix so a decision refreshes it. */
  adminOrganizerInbox: ["admin", "organizer-applications", "inbox"] as const,
  /** Inbox tables share their queue's prefix so a decision there refreshes them too. */
  adminEventInbox: ["admin", "event-reviews", "inbox"] as const,
  adminSettlementInbox: ["admin", "settlements", "inbox"] as const,
  adminLegalChanges: (queryKey: string) => ["admin", "legal-changes", queryKey] as const,
  adminLegalChangeCounts: (queryKey: string) => ["admin", "legal-changes", "counts", queryKey] as const,
  adminLegalChange: (id: string) => ["admin", "legal-change", id] as const,
  adminEventReviews: (queryKey: string) => ["admin", "event-reviews", queryKey] as const,
  adminEventReview: (id: string) => ["admin", "event-review", id] as const,
  adminSettlements: (queryKey: string) => ["admin", "settlements", queryKey] as const,
  adminSettlement: (id: string) => ["admin", "settlement", id] as const,
  adminDebts: (queryKey: string) => ["admin", "debts", queryKey] as const,
  adminDebt: (id: string) => ["admin", "debt", id] as const,
  adminOrganizations: (queryKey: string) => ["admin", "organizations", queryKey] as const,
  adminOrganizationCounts: (keyword: string) => ["admin", "organizations", "counts", keyword] as const,
  adminOrganization: (id: string) => ["admin", "organization", id] as const,
  adminOrganizationActivity: (id: string) => ["admin", "organization-activity", id] as const,
  adminOrganizationFigures: ["admin", "organization-figures"] as const,
  adminUsers: (queryKey: string) => ["admin", "users", queryKey] as const,
  adminUser: (id: string) => ["admin", "user", id] as const,
  adminCategories: ["admin", "categories"] as const,
  adminWaitingRoom: (sessionId: string) => ["admin", "waiting-room", sessionId] as const,
  adminFeaturedEvents: ["admin", "featured-events"] as const,
  adminFeaturableEvents: (term: string) => ["admin", "featurable-events", term] as const,
  adminPromotions: (queryKey: string) => ["admin", "promotions", queryKey] as const,
  adminPromotion: (id: string) => ["admin", "promotion", id] as const,
  adminPromotionScopeOptions: ["admin", "promotion-scope-options"] as const,
  adminFeeRates: ["admin", "fee-rates"] as const,
  adminRefundCap: ["admin", "refund-cap"] as const,
  adminSystemParameterOverview: ["admin", "system-parameters", "overview"] as const,
  adminDashboard: (period: string, from: string, to: string) => ["admin", "dashboard", period, from, to] as const,
  adminRefundBatch: (id: string) => ["admin", "refund-batch", id] as const,
  adminRefundBatchByRequest: (refundRequestId: string) =>
    ["admin", "refund-batch", "request", refundRequestId] as const,
  adminAuditLog: (recordId: string) => ["admin", "audit-log", recordId] as const,
  organizerApplication: ["organizer", "application"] as const,
  banks: ["banks"] as const,
  organizerContract: (locale: string) => ["organizer", "contract", locale] as const,
  unreadNotificationCount: ["notifications", "unread-count"] as const,
  notifications: ["notifications", "list"] as const,
  notificationList: (locale: string) => ["notifications", "list", locale] as const,
  upcomingEvents: (locale: string, cityCode: string | null) =>
    ["events", "upcoming", locale, cityCode ?? "all"] as const,
  /** @param filtersKey output of `searchFiltersKey` */
  searchEvents: (locale: string, filtersKey: string) =>
    ["events", "search", locale, filtersKey] as const,
  /** Queue entry of one session; never shared across visits (`gcTime: 0`). */
  waitingRoom: (sessionId: string, locale: string) => ["waiting-room", sessionId, locale] as const,
  waitingRoomEvent: (slug: string, locale: string) => ["waiting-room-event", slug, locale] as const,
  /** Prefix of every booking flow query, refreshed together after a hold changes. */
  booking: ["booking"] as const,
  bookingContext: (sessionId: string, locale: string) => ["booking", "context", sessionId, locale] as const,
  zoneSeats: (sessionId: string, zoneId: string) => ["booking", "seats", sessionId, zoneId] as const,
  reservation: (reservationId: string) => ["booking", "reservation", reservationId] as const,
  checkout: (reservationId: string, locale: string) => ["booking", "checkout", reservationId, locale] as const,
  /** Prefix of the checkout of one hold in every UI language. */
  checkoutOf: (reservationId: string) => ["booking", "checkout", reservationId] as const,
  paymentMethods: ["payment-methods"] as const,
  /** Order read by the payment result page. */
  paymentOrder: (orderId: string, locale: string) => ["orders", orderId, locale] as const,
  /** Prefix of every "Vé của tôi" query, dropped together on sign-out. */
  myTickets: ["my-tickets"] as const,
  upcomingTickets: ["my-tickets", "upcoming"] as const,
  pastTickets: ["my-tickets", "past"] as const,
  /** Snapshot of the upcoming tickets saved on this device (offline wallet). */
  ticketWallet: ["my-tickets", "wallet"] as const,
  /** Detail of one ticket, kept in its gateway shape so both UI languages render from it. */
  ticketDetail: (ticketId: string) => ["my-tickets", "detail", ticketId] as const,
  /** Copy of one ticket saved on this device (offline wallet). */
  offlineTicket: (ticketId: string) => ["my-tickets", "offline-ticket", ticketId] as const,
  /** QR state of one ticket and, while `ACTIVE`, its key. Never persisted outside the wallet. */
  qrCredential: (ticketId: string) => ["my-tickets", "qr-credential", ticketId] as const,
  /** QR key of one ticket saved on this device. */
  offlineQrKey: (ticketId: string) => ["my-tickets", "offline-qr-key", ticketId] as const,
  cancellationQuote: (orderId: string) => ["my-tickets", "cancellation-quote", orderId] as const,
  /** Buyer cancellation of one order and its refund; null data when the order has none. */
  orderCancellation: (orderId: string) => ["my-tickets", "cancellation", orderId] as const,
  keywordSuggestions: (locale: string, keyword: string) =>
    ["events", "suggestions", locale, keyword] as const,
};
