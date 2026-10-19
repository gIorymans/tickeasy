"use client";

import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

export interface AdminFilterTab {
  id: string;
  label: string;
  /** Records in this status for the current filters; hidden while unknown. */
  count: number | undefined;
  href: string;
}

/**
 * `filter-tab`: one tab per business status with its count ("Chờ duyệt 12"); the active tab has a
 * 2px ink underline. Tabs are links carrying the query string, so the view can be shared.
 */
export function AdminFilterTabs({ label, tabs, activeId }: { label: string; tabs: AdminFilterTab[]; activeId: string }) {
  const { formatCount } = useAdminFormatters();
  return (
    <nav aria-label={label} className="overflow-x-auto overflow-y-hidden border-b border-admin-border">
      <ul className="flex min-w-max">
        {tabs.map((tab) => {
          const isActive = tab.id === activeId;
          return (
            <li key={tab.id}>
              <Link
                href={tab.href}
                scroll={false}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex h-admin-row items-center gap-admin-sm border-b-2 px-admin-md text-admin-label-md whitespace-nowrap transition-colors duration-100 ease-out max-md:h-admin-tap-min",
                  isActive
                    ? "border-admin-ink text-admin-ink"
                    : "border-transparent text-admin-ink-muted hover:text-admin-ink",
                )}
              >
                {tab.label}
                {tab.count !== undefined && <span className="text-admin-number-md">{formatCount(tab.count)}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
