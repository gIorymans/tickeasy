"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { Container } from "@/components/layout/container";
import { EVENT_TAB_KEYS, eventTabFromPath, orgEventPath, type EventTabKey } from "@/config/org-routes";
import { useOrgEventHasSettlement } from "@/hooks/use-org-settlements";
import { Link, usePathname } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import type { OrgEvent } from "@/types/organization";
import { ORG_BELOW_HEADER_TOP_CLASS } from "../org-layout";
import { useOrgWorkspace } from "../org-workspace-context";

/**
 * Tabs the member may open: "Quyết toán" only for org managers, and only once a settlement
 * exists (ORGANIZATION_DESIGN.md Layout).
 */
export function useVisibleEventTabs(event: OrgEvent): EventTabKey[] {
  const { can } = useOrgWorkspace();
  const hasSettlement = useOrgEventHasSettlement(event.id);
  return EVENT_TAB_KEYS.filter(
    (tab) => tab !== "settlement" || (can("viewFinance") && (event.hasSettlement || hasSettlement)),
  );
}

/**
 * Tab row of an event profile (`event-tab`), sticky under the organization header. The current
 * tab has ink text and a 2px ink underline. On narrow screens the row scrolls sideways and the
 * current tab is scrolled into view.
 */
export function EventTabs({ event }: { event: OrgEvent }) {
  const t = useTranslations("EventProfile");
  const pathname = usePathname();
  const tabs = useVisibleEventTabs(event);
  const currentTab = eventTabFromPath(pathname, event.id);
  const listRef = useRef<HTMLUListElement>(null);
  const activeRef = useRef<HTMLAnchorElement>(null);

  // Center the current tab so neighbours on both sides show the row scrolls. Scroll only the
  // row sideways; scrollIntoView would also scroll the page.
  useEffect(() => {
    const list = listRef.current;
    const active = activeRef.current;
    if (!list || !active) return;
    const start = active.offsetLeft - list.offsetLeft;
    list.scrollLeft = start - (list.clientWidth - active.offsetWidth) / 2;
  }, [currentTab]);

  return (
    <nav
      aria-label={t("tabsLabel")}
      className={cn("sticky z-20 mt-lg border-b border-border bg-surface", ORG_BELOW_HEADER_TOP_CLASS)}
    >
      <Container width="workspace">
        <ul ref={listRef} className="-mx-md flex overflow-x-auto scrollbar-none">
          {tabs.map((tab) => {
            const isActive = tab === currentTab;
            return (
              <li key={tab} className="flex shrink-0">
                <Link
                  ref={isActive ? activeRef : undefined}
                  href={orgEventPath(event.id, tab)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "inline-flex h-tap-min items-center border-b-2 px-md text-label-md whitespace-nowrap transition-colors duration-120 ease-out",
                    isActive ? "border-ink text-ink" : "border-transparent text-ink-muted hover:text-ink",
                  )}
                >
                  {t(`tabs.${tab}`)}
                </Link>
              </li>
            );
          })}
        </ul>
      </Container>
    </nav>
  );
}
