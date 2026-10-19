"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { MAIN_CONTENT_ID } from "@/components/layout/layout-constants";
import { cn } from "@/lib/cn";
import type { PlatformStaff } from "@/types/admin";
import { AdminAccountMenu } from "./admin-account-menu";
import { AdminBrand } from "./admin-brand";
import { AdminGlobalSearch } from "./admin-global-search";
import { AdminLocaleSwitcher } from "./admin-locale-switcher";
import { AdminNavMenu } from "./admin-nav-menu";

const APP_BAR_ROW_CLASS = "flex h-full items-center gap-admin-sm px-admin-lg md:gap-admin-lg";

/**
 * `app-bar` frame: 48px including the bottom rule, so the sticky sidebar below it fills the
 * viewport exactly. White, with the skip link to the page content.
 */
function AppBarFrame({ children }: { children: ReactNode }) {
  const t = useTranslations("AdminShell");
  return (
    <header className="sticky top-0 z-30 h-admin-app-bar border-b border-admin-border bg-admin-surface">
      <a
        href={`#${MAIN_CONTENT_ID}`}
        className="sr-only rounded-admin-sm bg-admin-surface p-admin-sm text-admin-label-md text-admin-ink focus:not-sr-only focus:absolute focus:top-admin-xs focus:left-admin-xs focus:z-40"
      >
        {t("skipToContent")}
      </a>
      {children}
    </header>
  );
}

interface AdminAppBarProps {
  staff: PlatformStaff;
  /** Locale-free current path. */
  pathname: string;
  isLoggingOut: boolean;
  onLogout: () => void;
}

/**
 * Top bar of the admin area: menu button (below 1280px), logo and environment tag, global search
 * in the middle, language and account on the right. Below 768px language and account move into
 * the full-screen menu.
 */
export function AdminAppBar({ staff, pathname, isLoggingOut, onLogout }: AdminAppBarProps) {
  const accountControls = (
    <>
      <AdminLocaleSwitcher pathname={pathname} />
      <AdminAccountMenu staff={staff} isLoggingOut={isLoggingOut} onLogout={onLogout} />
    </>
  );

  return (
    <AppBarFrame>
      <div className={APP_BAR_ROW_CLASS}>
        <div className="flex shrink-0 items-center gap-admin-sm md:flex-1 md:basis-0">
          <AdminNavMenu pathname={pathname} phoneExtras={accountControls} />
          <AdminBrand />
        </div>
        {/* 420px wide (`search-global`), shrinking first when the bar runs out of room. */}
        <div className="min-w-0 flex-1 md:w-[420px] md:flex-initial">
          <AdminGlobalSearch pathname={pathname} />
        </div>
        <div className="hidden min-w-0 items-center justify-end gap-admin-xs md:flex md:flex-1 md:basis-0">
          {accountControls}
        </div>
      </div>
    </AppBarFrame>
  );
}

/**
 * App bar without navigation, search or account, for states where the admin area is not
 * usable (loading the role, 403, sign-in redirect, failure).
 * @param pathname locale-free current path, for the language switch; null hides it
 */
export function AdminBareAppBar({ pathname }: { pathname: string | null }) {
  return (
    <AppBarFrame>
      <div className={cn(APP_BAR_ROW_CLASS, "justify-between")}>
        <AdminBrand linked={false} />
        {pathname !== null && <AdminLocaleSwitcher pathname={pathname} />}
      </div>
    </AppBarFrame>
  );
}
