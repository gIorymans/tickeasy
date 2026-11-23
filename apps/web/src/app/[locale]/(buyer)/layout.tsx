import { BottomNav } from "@/components/layout/bottom-nav";
import { BOTTOM_NAV_OFFSET_CLASS, MAIN_CONTENT_ID } from "@/components/layout/layout-constants";
import { SiteFooter } from "@/components/layout/site-footer";
import { SiteHeader } from "@/components/layout/site-header";
import { resolvePageLocale } from "@/i18n/page-locale";
import { cn } from "@/lib/cn";
import type { ReactNode } from "react";

/** Chrome shared by every buyer screen: header, footer and phone tab bar. */
export default async function BuyerLayout({ children }: { children: ReactNode }) {
  // Every layout registers the locale itself: the header and footer read translations.
  await resolvePageLocale();
  return (
    <div data-buyer-shell className={cn("flex flex-1 flex-col", BOTTOM_NAV_OFFSET_CLASS)}>
      <SiteHeader />
      <main id={MAIN_CONTENT_ID} className="flex-1">
        {children}
      </main>
      <SiteFooter />
      <BottomNav />
    </div>
  );
}
