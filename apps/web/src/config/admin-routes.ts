/**
 * Platform admin paths (without locale prefix). The admin root is "Việc cần xử lý", the default
 * page after sign-in (ADMIN_DESIGN.md Overview); the dashboard sits last in the navigation.
 */
export const ADMIN_ROUTES = {
  root: "/admin",
  inbox: "/admin",
  organizerApplications: "/admin/organizer-applications",
  legalChanges: "/admin/legal-changes",
  eventReviews: "/admin/event-reviews",
  refundRequests: "/admin/refund-requests",
  settlements: "/admin/settlements",
  debts: "/admin/debts",
  organizations: "/admin/organizations",
  users: "/admin/users",
  categories: "/admin/categories",
  featuredEvents: "/admin/featured-events",
  promotions: "/admin/promotions",
  feeRates: "/admin/fee-rates",
  systemParameters: "/admin/system-parameters",
  dashboard: "/admin/dashboard",
} as const;

export type AdminPageKey = Exclude<keyof typeof ADMIN_ROUTES, "root">;

/** Navigation items that are review queues and carry a pending count. */
export const ADMIN_QUEUE_KEYS = ["organizerApplications", "legalChanges", "eventReviews"] as const;

export type AdminQueueKey = (typeof ADMIN_QUEUE_KEYS)[number];

export type AdminNavGroupKey = "queues" | "money" | "partners" | "content" | "config";

export interface AdminNavGroup {
  key: AdminNavGroupKey;
  /** Page opened by the group title; the queue group title opens "Việc cần xử lý". */
  href?: string;
  items: readonly Exclude<AdminPageKey, "inbox" | "dashboard">[];
}

/**
 * Sidebar groups by job, not by data table (ADMIN_DESIGN.md Layout). "Tổng quan" is rendered
 * above every group.
 */
export const ADMIN_NAV_GROUPS: readonly AdminNavGroup[] = [
  {
    key: "queues",
    href: ADMIN_ROUTES.inbox,
    items: ["organizerApplications", "legalChanges", "eventReviews", "refundRequests"],
  },
  { key: "money", items: ["settlements", "debts"] },
  { key: "partners", items: ["organizations", "users"] },
  { key: "content", items: ["categories", "featuredEvents", "promotions"] },
  { key: "config", items: ["feeRates", "systemParameters"] },
];

/**
 * True when `pathname` is the page of `key` or nested below it. The inbox is the admin root,
 * so it only matches exactly.
 * @param pathname locale-free current path
 */
export function isAdminPageActive(key: AdminPageKey, pathname: string): boolean {
  const href = ADMIN_ROUTES[key];
  if (key === "inbox") return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

/** @param accountId identity `accounts` id */
export function adminUserPath(accountId: string): string {
  return `${ADMIN_ROUTES.users}/${encodeURIComponent(accountId)}`;
}

/** @param organizationId identity `organizations` id */
export function adminOrganizationPath(organizationId: string): string {
  return `${ADMIN_ROUTES.organizations}/${encodeURIComponent(organizationId)}`;
}

/** @param applicationId identity `organizations` id of an application under review */
export function adminOrganizerApplicationPath(applicationId: string): string {
  return `${ADMIN_ROUTES.organizerApplications}/${encodeURIComponent(applicationId)}`;
}

/** @param eventId catalog `events` id */
export function adminEventReviewPath(eventId: string): string {
  return `${ADMIN_ROUTES.eventReviews}/${encodeURIComponent(eventId)}`;
}

/** @param changeId legal change request id */
export function adminLegalChangePath(changeId: string): string {
  return `${ADMIN_ROUTES.legalChanges}/${encodeURIComponent(changeId)}`;
}

/** @param settlementId analytics `settlements` id */
export function adminSettlementPath(settlementId: string): string {
  return `${ADMIN_ROUTES.settlements}/${encodeURIComponent(settlementId)}`;
}

export function adminRefundBatchPath(refundBatchId: string): string {
  return `/admin/refund-batches/${encodeURIComponent(refundBatchId)}`;
}

/** @param debtId debt id (TASK 12) */
export function adminDebtPath(debtId: string): string {
  return `${ADMIN_ROUTES.debts}/${encodeURIComponent(debtId)}`;
}

/** @param promotionId booking `vouchers` id (TASK 17) */
export function adminPromotionPath(promotionId: string): string {
  return `${ADMIN_ROUTES.promotions}/${encodeURIComponent(promotionId)}`;
}

/** Edit form of a platform voucher (TASK 17). */
export function adminPromotionEditPath(promotionId: string): string {
  return `${adminPromotionPath(promotionId)}/edit`;
}

/** Create form of a platform voucher (TASK 17). */
export const ADMIN_PROMOTION_NEW_PATH = `${ADMIN_ROUTES.promotions}/new`;

/** @param refundRequestId catalog `refund_requests` id */
export function adminRefundRequestPath(refundRequestId: string): string {
  return `${ADMIN_ROUTES.refundRequests}/${encodeURIComponent(refundRequestId)}`;
}
