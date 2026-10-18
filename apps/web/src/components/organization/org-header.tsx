"use client";

import { useTranslations } from "next-intl";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { MAIN_CONTENT_ID } from "@/components/layout/layout-constants";
import { NotificationBell } from "@/components/layout/notification-bell";
import { ORG_ROUTES } from "@/config/org-routes";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { getOrgNavItems, isOrgNavItemActive } from "@/lib/organization/permissions";
import type { OrgMembership } from "@/types/organization";
import { OrgAccountMenu } from "./org-account-menu";
import { OrgIdentity, OrgLogo } from "./org-identity";
import { OrgMobileMenu } from "./org-mobile-menu";
import { OrgNav } from "./org-nav";
import { ORG_HEADER_HEIGHT_CLASS } from "./org-layout";

interface OrgHeaderProps {
  membership: OrgMembership;
  /** Locale-free current path. */
  pathname: string;
}

/**
 * Organization-level header (`workspace-header`): Tickeasy logo, divider, organization and role,
 * the role's sections, then notifications, language and account. Below 1024px it shrinks to the
 * organization logo, the current page name and a menu button opening a bottom sheet.
 */
export function OrgHeader({ membership, pathname }: OrgHeaderProps) {
  const t = useTranslations("OrgHeader");
  const tHeader = useTranslations("Header");
  const tPages = useTranslations("OrgPages");
  const items = getOrgNavItems(membership);
  const activeItem = items.find((item) => isOrgNavItemActive(item, pathname));
  const isEditor = pathname.startsWith(ORG_ROUTES.eventEditor);
  const currentPageName = activeItem ? tPages(activeItem.key) : isEditor ? tPages("eventEditor") : "";

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-surface">
      <a
        href={`#${MAIN_CONTENT_ID}`}
        className="sr-only focus:not-sr-only focus:absolute focus:top-sm focus:left-sm focus:z-40 focus:bg-surface focus:p-sm focus:text-label-md"
      >
        {tHeader("skipToContent")}
      </a>

      <div className="px-margin-mobile md:px-margin-desktop">
        {/* Desktop and wide tablets */}
        <div className={cn("mx-auto hidden w-full max-w-workspace-max items-stretch gap-lg lg:flex", ORG_HEADER_HEIGHT_CLASS)}>
          <div className="flex min-w-0 shrink items-center gap-lg">
            <Link
              href={ORG_ROUTES.events}
              aria-label={t("homeLink")}
              className="inline-flex h-tap-min shrink-0 items-center rounded-sm text-headline-sm text-ink"
            >
              Tickeasy
            </Link>
            <span aria-hidden className="h-xl w-px shrink-0 bg-border" />
            <OrgIdentity membership={membership} />
          </div>
          <div className="flex flex-1 justify-center">
            <OrgNav items={items} pathname={pathname} />
          </div>
          <div className="flex shrink-0 items-center gap-xs">
            <NotificationBell />
            <LocaleSwitcher />
            <OrgAccountMenu />
          </div>
        </div>

        {/* Phones and small tablets */}
        <div className={cn("flex items-center gap-md lg:hidden", ORG_HEADER_HEIGHT_CLASS)}>
          <Link
            href={ORG_ROUTES.events}
            aria-label={t("homeLink")}
            className="inline-flex size-tap-min shrink-0 items-center justify-center rounded-sm"
          >
            <OrgLogo membership={membership} />
          </Link>
          <p className="min-w-0 flex-1 truncate text-headline-sm text-ink">{currentPageName}</p>
          <OrgMobileMenu membership={membership} items={items} pathname={pathname} />
        </div>
      </div>
    </header>
  );
}
