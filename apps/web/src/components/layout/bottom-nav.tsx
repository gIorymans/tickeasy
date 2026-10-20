"use client";

import { Compass, Search, Ticket, UserRound, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { AUTH_PATH_PREFIXES, matchesPathPrefix, ROUTES } from "@/config/routes";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

interface BottomNavItem {
  href: string;
  labelKey: "explore" | "search" | "myTickets" | "account";
  icon: LucideIcon;
  /** Extra prefixes that should highlight this item. */
  activePrefixes: readonly string[];
}

const ITEMS: readonly BottomNavItem[] = [
  { href: ROUTES.home, labelKey: "explore", icon: Compass, activePrefixes: [] },
  { href: ROUTES.search, labelKey: "search", icon: Search, activePrefixes: [ROUTES.search] },
  {
    href: ROUTES.myTickets,
    labelKey: "myTickets",
    icon: Ticket,
    activePrefixes: [ROUTES.myTickets],
  },
  {
    href: ROUTES.profile,
    labelKey: "account",
    icon: UserRound,
    activePrefixes: [ROUTES.profile, ROUTES.orders, ROUTES.notifications, ...AUTH_PATH_PREFIXES],
  },
];

function isItemActive(item: BottomNavItem, pathname: string): boolean {
  if (item.href === ROUTES.home) return pathname === ROUTES.home;
  return item.activePrefixes.some((prefix) => matchesPathPrefix(pathname, prefix));
}

function BottomNavItems({ pathname }: { pathname: string | null }) {
  const t = useTranslations("BottomNav");

  return (
    <ul className="grid h-4xl grid-cols-4">
      {ITEMS.map((item) => {
        const isActive = pathname !== null && isItemActive(item, pathname);
        const Icon = item.icon;
        return (
          <li key={item.labelKey} className="flex">
            <Link
              href={item.href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-xs border-t-2 text-label-sm",
                isActive
                  ? "border-ink font-semibold text-ink"
                  : "border-transparent text-ink-subtle",
              )}
            >
              <Icon aria-hidden size={24} strokeWidth={1.75} />
              <span>{t(item.labelKey)}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function ActiveBottomNavItems() {
  return <BottomNavItems pathname={usePathname()} />;
}

/**
 * Phone-only tab bar. The active tab is marked by weight, colour and a top bar, not colour alone.
 * The pathname is unknown while prerendering a route with a runtime param, so the tabs first
 * render without an active one inside `<Suspense>`.
 */
export function BottomNav() {
  const t = useTranslations("BottomNav");

  return (
    <nav
      aria-label={t("label")}
      className="fixed inset-x-0 bottom-0 z-30 bg-surface pb-[env(safe-area-inset-bottom)] shadow-sticky-bar md:hidden"
    >
      <Suspense fallback={<BottomNavItems pathname={null} />}>
        <ActiveBottomNavItems />
      </Suspense>
    </nav>
  );
}
