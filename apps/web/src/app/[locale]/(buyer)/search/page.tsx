import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { Container } from "@/components/layout/container";
import { SearchSection } from "@/components/search/search-section";
import { SearchScreenSkeleton } from "@/components/search/search-skeleton";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("search");

/**
 * Search and filter events by keyword, city, date, category and price (FR20).
 * The heading ships in the static shell; everything that depends on the query
 * string streams in behind the `<Suspense>` boundary.
 */
export default async function SearchPage({ searchParams }: PageProps<"/[locale]/search">) {
  const locale = await resolvePageLocale();
  const t = await getTranslations({ locale, namespace: "Search" });

  return (
    <Container className="flex flex-col gap-xl py-xl md:gap-2xl md:py-2xl">
      <h1 className="text-headline-lg text-ink">{t("heading")}</h1>
      <Suspense fallback={<SearchScreenSkeleton />}>
        <SearchSection locale={locale} searchParams={searchParams} />
      </Suspense>
    </Container>
  );
}
