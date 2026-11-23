import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Container } from "@/components/layout/container";
import { CategorySections } from "@/components/home/category-sections";
import { FeaturedEvents } from "@/components/home/featured-events";
import { HomeCityProvider } from "@/components/home/home-city-context";
import { HomeHero } from "@/components/home/home-hero";
import { PromoBanner } from "@/components/home/promo-banner";
import { HOME_PROMOTION } from "@/config/home-promotions";
import {
  QuickSearchSection,
  UpcomingEventsSection,
} from "@/components/home/home-discovery-sections";
import { QuickSearchSkeleton, UpcomingEventsSkeleton } from "@/components/home/home-skeletons";
import { resolvePageLocale } from "@/i18n/page-locale";

const OPEN_GRAPH_LOCALE = { vi: "vi_VN", en: "en_US" } as const;

export async function generateMetadata(): Promise<Metadata> {
  const locale = await resolvePageLocale();
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return {
    title: { absolute: t("siteName") },
    description: t("description"),
    alternates: { languages: { vi: "/", en: "/en" } },
    openGraph: {
      type: "website",
      siteName: t("siteName"),
      title: t("siteName"),
      description: t("description"),
      locale: OPEN_GRAPH_LOCALE[locale],
    },
  };
}

/**
 * Home: quick search, featured strip, categories and the upcoming schedule (FR19).
 * Featured events and categories are cached and ship in the static shell; the
 * sections that depend on the remembered city stream in behind their own boundaries.
 */
export default async function HomePage() {
  const locale = await resolvePageLocale();
  const t = await getTranslations({ locale, namespace: "Home" });

  return (
    <HomeCityProvider>
      <HomeHero heading={t("searchHeading")} tagline={t("searchTagline")}>
        <Suspense fallback={<QuickSearchSkeleton />}>
          <QuickSearchSection locale={locale} />
        </Suspense>
      </HomeHero>

      <Container className="flex flex-col gap-2xl py-2xl md:gap-3xl md:py-3xl">
        <FeaturedEvents locale={locale} />
        <CategorySections locale={locale} />
        {HOME_PROMOTION && <PromoBanner promotion={HOME_PROMOTION} />}

        <Suspense fallback={<UpcomingEventsFallback heading={t("upcomingHeading")} />}>
          <UpcomingEventsSection locale={locale} />
        </Suspense>
      </Container>
    </HomeCityProvider>
  );
}

function UpcomingEventsFallback({ heading }: { heading: string }) {
  return (
    <section className="flex flex-col gap-lg">
      <h2 className="text-headline-md text-ink">{heading}</h2>
      <UpcomingEventsSkeleton />
    </section>
  );
}
