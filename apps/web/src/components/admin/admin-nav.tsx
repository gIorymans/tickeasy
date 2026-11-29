"use client";

import {
  Building,
  Calculator,
  CalendarCheck,
  ClipboardCheck,
  FilePenLine,
  HandCoins,
  LayoutDashboard,
  Percent,
  Pin,
  SlidersHorizontal,
  Tags,
  Ticket,
  TicketPercent,
  Undo2,
  Users,
  type LucideIcon,
} from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useId } from "react";
import {
  ADMIN_NAV_GROUPS,
  ADMIN_QUEUE_KEYS,
  ADMIN_ROUTES,
  isAdminPageActive,
  type AdminNavGroup,
  type AdminPageKey,
  type AdminQueueKey,
} from "@/config/admin-routes";
import { useAdminQueueCounts } from "@/hooks/use-admin-queue-counts";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import type { QueueCount, QueueCounts } from "@/types/admin";
import { ADMIN_CONTROL_MIN_HEIGHT_CLASS, adminButtonVariants } from "./ui/admin-button-variants";
import { AdminNotice } from "./ui/admin-notice";

const NAV_ICON: Record<Exclude<AdminPageKey, "inbox">, LucideIcon> = {
  organizerApplications: ClipboardCheck,
  legalChanges: FilePenLine,
  eventReviews: CalendarCheck,
  refundRequests: Undo2,
  settlements: Calculator,
  debts: HandCoins,
  organizations: Building,
  users: Users,
  categories: Tags,
  featuredEvents: Pin,
  promotions: TicketPercent,
  eventsOnSale: Ticket,
  feeRates: Percent,
  systemParameters: SlidersHorizontal,
  dashboard: LayoutDashboard,
};

function isQueueKey(key: AdminPageKey): key is AdminQueueKey {
  return ADMIN_QUEUE_KEYS.some((queue) => queue === key);
}

interface AdminNavProps {
  /** Locale-free current path. */
  pathname: string;
  /** Called after a link is followed, to close the drawer or full-screen menu. */
  onNavigate?: () => void;
}

/**
 * Left navigation grouped by job (ADMIN_DESIGN.md Layout): "Tổng quan" first (moved to the top at
 * the product owner's request), then review queues with their pending counts, money, partners,
 * content and configuration. The queue group title
 * opens "Việc cần xử lý". A failed count request only replaces the counts with a notice.
 */
export function AdminNav({ pathname, onNavigate }: AdminNavProps) {
  const t = useTranslations("AdminNav");
  const countsQuery = useAdminQueueCounts();

  return (
    <nav aria-label={t("label")} className="flex min-h-full flex-col gap-admin-lg p-admin-sm">
      {countsQuery.isError && !countsQuery.data && (
        <AdminNotice
          tone="danger"
          message={t("countsFailed")}
          action={
            <button
              type="button"
              onClick={() => void countsQuery.refetch()}
              disabled={countsQuery.isFetching}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {countsQuery.isFetching ? t("retrying") : t("retry")}
            </button>
          }
        />
      )}
      <ul className="border-b border-admin-border pb-admin-sm">
        <li>
          <NavItem pageKey="dashboard" pathname={pathname} onNavigate={onNavigate} />
        </li>
      </ul>
      {ADMIN_NAV_GROUPS.map((group) => (
        <NavGroup
          key={group.key}
          group={group}
          pathname={pathname}
          counts={countsQuery.data}
          onNavigate={onNavigate}
        />
      ))}
    </nav>
  );
}

interface NavGroupProps {
  group: AdminNavGroup;
  pathname: string;
  counts: QueueCounts | undefined;
  onNavigate?: () => void;
}

function NavGroup({ group, pathname, counts, onNavigate }: NavGroupProps) {
  const t = useTranslations("AdminNav.groups");
  const headingId = useId();
  const isGroupPageActive = group.href === ADMIN_ROUTES.inbox && isAdminPageActive("inbox", pathname);

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-admin-xs">
      <h2 id={headingId} className="text-admin-label-sm text-admin-ink-subtle">
        {group.href ? (
          <Link
            href={group.href}
            onClick={onNavigate}
            aria-current={isGroupPageActive ? "page" : undefined}
            className={cn(
              "flex items-center rounded-admin-sm px-admin-md py-admin-xs transition-colors duration-100 ease-out max-md:min-h-admin-tap-min",
              isGroupPageActive
                ? "bg-admin-table-header text-admin-ink"
                : "hover:bg-admin-row-hover hover:text-admin-ink",
            )}
          >
            {t(group.key)}
          </Link>
        ) : (
          <span className="block px-admin-md">{t(group.key)}</span>
        )}
      </h2>
      <ul className="flex flex-col">
        {group.items.map((key) => (
          <li key={key}>
            <NavItem
              pageKey={key}
              pathname={pathname}
              count={isQueueKey(key) ? counts?.[key] : undefined}
              onNavigate={onNavigate}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

interface NavItemProps {
  pageKey: Exclude<AdminPageKey, "inbox">;
  pathname: string;
  count?: QueueCount;
  onNavigate?: () => void;
}

/** `nav-item` / `nav-item-active`, with the queue's `nav-count` when it has one. */
function NavItem({ pageKey, pathname, count, onNavigate }: NavItemProps) {
  const tPages = useTranslations("AdminPages");
  const isActive = isAdminPageActive(pageKey, pathname);
  const Icon = NAV_ICON[pageKey];

  return (
    <Link
      href={ADMIN_ROUTES[pageKey]}
      onClick={onNavigate}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "flex items-center gap-admin-sm rounded-admin-sm px-admin-md py-admin-xs text-admin-label-md transition-colors duration-100 ease-out",
        ADMIN_CONTROL_MIN_HEIGHT_CLASS,
        isActive
          ? "bg-admin-table-header text-admin-ink"
          : "text-admin-ink-muted hover:bg-admin-row-hover hover:text-admin-ink",
      )}
    >
      <Icon aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
      <span className="min-w-0 flex-1 break-words">{tPages(pageKey)}</span>
      {count && <NavCount count={count} isOnActiveItem={isActive} />}
    </Link>
  );
}

/**
 * `nav-count`: pending items of a queue, a bare number at the end of the item. With overdue
 * items it switches to `nav-count-overdue` and shows the overdue number instead; the full figure
 * ("12 việc chờ, 3 quá hạn") is always read to screen readers.
 * `neutral-tag-surface` is the same grey as `nav-item-active`, so on the active item the plain
 * count sits on white to stay visible.
 */
function NavCount({ count, isOnActiveItem }: { count: QueueCount; isOnActiveItem: boolean }) {
  const t = useTranslations("AdminNav");
  const format = useFormatter();
  if (count.pending === 0 && count.overdue === 0) return null;
  const isOverdue = count.overdue > 0;
  const description = isOverdue
    ? t("countWithOverdue", { pending: count.pending, overdue: count.overdue })
    : t("count", { pending: count.pending });

  return (
    <span
      className={cn(
        "shrink-0 rounded-admin-sm px-[6px] text-admin-number-md",
        isOverdue
          ? "bg-admin-danger-surface text-admin-danger"
          : cn("text-admin-ink", isOnActiveItem ? "bg-admin-surface" : "bg-admin-neutral-tag-surface"),
      )}
    >
      <span aria-hidden>{format.number(isOverdue ? count.overdue : count.pending)}</span>
      <span className="sr-only">{description}</span>
    </span>
  );
}
