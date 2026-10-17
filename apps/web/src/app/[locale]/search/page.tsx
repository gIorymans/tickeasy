import { resolvePageLocale } from "@/i18n/page-locale";
import { buildPageMetadata, PendingPage } from "@/components/feedback/pending-page";

export const generateMetadata = buildPageMetadata("search");

export default async function SearchPage() {
  await resolvePageLocale();
  return <PendingPage titleKey="search" />;
}
