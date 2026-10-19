"use client";

import { useTranslations } from "next-intl";
import { EventListFooter } from "@/components/events/event-list-footer";
import { EventScheduleList } from "@/components/events/event-schedule-list";
import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";
import { useUpcomingEvents } from "@/hooks/use-upcoming-events";
import type { EventSummaryPage } from "@/services/catalog-service";
import type { City } from "@/types/catalog";
import { useHomeCity } from "./home-city-context";
import { UpcomingEventsSkeleton } from "./home-skeletons";

interface UpcomingEventsProps {
  cities: City[];
  initialCityCode: string | null;
  initialPage: EventSummaryPage | null;
}

/** "Coming up" schedule for the selected city, grouped by day, with "Show more". */
export function UpcomingEvents({ cities, initialCityCode, initialPage }: UpcomingEventsProps) {
  const t = useTranslations("Home");
  const { cityCode, openPicker } = useHomeCity(initialCityCode);
  const query = useUpcomingEvents({ cityCode, initialPage, initialCityCode });

  const events = query.data?.pages.flatMap((page) => page.items) ?? [];
  const total = query.data?.pages.at(-1)?.meta.total ?? 0;
  const cityName = cities.find((city) => city.code === cityCode)?.name ?? null;

  return (
    <section aria-labelledby="home-upcoming" className="flex flex-col gap-lg">
      <h2 id="home-upcoming" className="text-headline-md text-ink">
        {t("upcomingHeading")}
      </h2>

      {query.isPending && <UpcomingEventsSkeleton />}

      {query.isError && !query.data && (
        <InlineError
          message={t("upcomingError")}
          action={
            <Button
              variant="secondary"
              disabled={query.isFetching}
              onClick={() => query.refetch()}
            >
              {query.isFetching ? t("retrying") : t("retry")}
            </Button>
          }
        />
      )}

      {query.isSuccess && events.length === 0 && (
        <div className="flex flex-col items-start gap-md bg-surface p-lg">
          <p className="text-body-md text-ink">
            {cityName ? t("upcomingEmptyInCity", { city: cityName }) : t("upcomingEmpty")}
          </p>
          {cityName && (
            <Button variant="secondary" onClick={openPicker}>
              {t("changeCity")}
            </Button>
          )}
        </div>
      )}

      {events.length > 0 && (
        <>
          <EventScheduleList events={events} groupByDay />
          <EventListFooter
            shown={events.length}
            total={total}
            hasNextPage={query.hasNextPage}
            isFetchingNextPage={query.isFetchingNextPage}
            isFetchNextPageError={query.isFetchNextPageError}
            onLoadMore={() => query.fetchNextPage()}
          />
        </>
      )}
    </section>
  );
}
