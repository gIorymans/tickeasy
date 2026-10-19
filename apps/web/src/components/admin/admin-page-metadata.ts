import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { resolvePageLocale } from "@/i18n/page-locale";
import type messages from "@/messages/vi.json";

export type AdminPageTitleKey = keyof (typeof messages)["AdminPages"];

/** Builds `generateMetadata` for an admin page, titled from `AdminPages`; admin pages are never indexed. */
export function buildAdminPageMetadata(titleKey: AdminPageTitleKey) {
  return async function generateMetadata(): Promise<Metadata> {
    const locale = await resolvePageLocale();
    const t = await getTranslations({ locale, namespace: "AdminPages" });
    return { title: t(titleKey), robots: { index: false } };
  };
}
