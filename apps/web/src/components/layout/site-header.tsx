import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { ROUTES } from "@/config/routes";
import { Link } from "@/i18n/navigation";
import { BrandLogo } from "./brand-logo";
import { Container } from "./container";
import { HeaderAccount } from "./header-account";
import { HeaderSearch } from "./header-search";
import { LocaleSwitcher } from "./locale-switcher";
import { HEADER_SLOT_ID, MAIN_CONTENT_ID } from "./layout-constants";
import { OfflineBanner } from "./offline-banner";

/** Global header: logo, compact search, language, notifications and account. */
export function SiteHeader() {
  const t = useTranslations("Header");

  return (
    <header className="sticky top-0 z-30 bg-surface">
      <a
        href={`#${MAIN_CONTENT_ID}`}
        className="sr-only focus:not-sr-only focus:absolute focus:top-sm focus:left-sm focus:z-40 focus:bg-surface focus:p-sm focus:text-label-md"
      >
        {t("skipToContent")}
      </a>
      <div className="border-b border-border">
        <Container className="flex h-4xl items-center gap-lg">
          <Link
            href={ROUTES.home}
            aria-label={t("homeLink")}
            className="inline-flex h-tap-min shrink-0 items-center rounded-sm"
          >
            <BrandLogo />
          </Link>
          <div className="flex min-w-0 flex-1 items-center justify-end gap-sm md:gap-lg">
            {/* Path-dependent parts suspend while prerendering a route with a runtime param. */}
            <Suspense fallback={null}>
              <HeaderSearch />
            </Suspense>
            <div className="flex shrink-0 items-center gap-xs">
              <LocaleSwitcher />
              <HeaderAccount />
            </div>
          </div>
        </Container>
      </div>
      <div id={HEADER_SLOT_ID} />
      <Suspense fallback={null}>
        <OfflineBanner />
      </Suspense>
    </header>
  );
}
