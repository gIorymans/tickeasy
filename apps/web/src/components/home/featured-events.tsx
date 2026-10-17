import { getTranslations } from "next-intl/server";
import { InlineError } from "@/components/feedback/inline-error";
import { RefreshButton } from "@/components/feedback/refresh-button";
import type { AppLocale } from "@/i18n/routing";
import { getCachedFeaturedEvents } from "@/services/catalog-cache";
import type { EventSummary } from "@/types/catalog";
import { FeaturedCarousel } from "./featured-carousel";
import { FeaturedEventCard } from "./featured-event-card";

/**
 * Horizontal strip of events the admin marked as featured. The whole strip,
 * heading included, is left out when there is nothing featured.
 */
export async function FeaturedEvents({ locale }: { locale: AppLocale }) {
  const t = await getTranslations({ locale, namespace: "Home" });

  let events: EventSummary[];
  try {
    events = await getCachedFeaturedEvents(locale);
  } catch (error) {
    console.error("Failed to load featured events", error);
    return (
      <section aria-labelledby="home-featured" className="flex flex-col gap-lg">
        <h2 id="home-featured" className="text-headline-md text-ink">
          {t("featuredHeading")}
        </h2>
        <InlineError
          message={t("featuredError")}
          action={<RefreshButton pendingLabel={t("retrying")}>{t("retry")}</RefreshButton>}
        />
      </section>
    );
  }

  if (events.length === 0) return null;

  return (
    <FeaturedCarousel
      heading={t("featuredHeading")}
      previousLabel={t("featuredPrevious")}
      nextLabel={t("featuredNext")}
    >
      {events.map((event, index) => (
        <li
          key={event.id}
          className="w-[85%] shrink-0 snap-start md:w-[calc((100%-2*var(--spacing-xl))/3)]"
        >
          <FeaturedEventCard event={event} isAboveFold={index === 0} />
        </li>
      ))}
    </FeaturedCarousel>
  );
}
