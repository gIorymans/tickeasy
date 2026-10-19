import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { resolvePageLocale } from "@/i18n/page-locale";
import type messages from "@/messages/vi.json";

export type OrgPageTitleKey = keyof (typeof messages)["OrgPages"];
export type EventTabTitleKey = keyof (typeof messages)["EventProfile"]["tabs"];

/** Builds `generateMetadata` for an organization-level page, titled from `OrgPages`. */
export function buildOrgPageMetadata(titleKey: OrgPageTitleKey) {
  return async function generateMetadata(): Promise<Metadata> {
    const locale = await resolvePageLocale();
    const t = await getTranslations({ locale, namespace: "OrgPages" });
    return { title: t(titleKey), robots: { index: false } };
  };
}

/** Builds `generateMetadata` for one event profile tab, titled with the tab name. */
export function buildEventTabMetadata(tab: EventTabTitleKey) {
  return async function generateMetadata(): Promise<Metadata> {
    const locale = await resolvePageLocale();
    const t = await getTranslations({ locale, namespace: "EventProfile.tabs" });
    return { title: t(tab), robots: { index: false } };
  };
}
