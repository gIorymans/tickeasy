"use client";

import { useTranslations } from "next-intl";
import { EventRow } from "@/components/events/event-row";
import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { useUpcomingEvents } from "@/hooks/use-upcoming-events";
import type { EventSummaryPage } from "@/services/catalog-service";
import type { City, EventSummary } from "@/types/catalog";
import { useHomeCity } from "./home-city-context";
import { UpcomingEventsSkeleton } from "./home-skeletons";

interface UpcomingEventsProps {
  cities: City[];
  initialCityCode: string | null;
  initialPage: EventSummaryPage | null;
}

interface DayGroup {
  dateKey: string;
  label: string;
  events: EventSummary[];
}

/** Groups events (already ordered by nearest session) by local day of that session. */
function useDayGroups(events: EventSummary[]): DayGroup[] {
  const { describeDate } = useEventFormatters();
  const groups: DayGroup[] = [];
  for (const event of events) {
    if (!event.nextSessionStartsAt) continue;
    const date = describeDate(event.nextSessionStartsAt);
    const last = groups.at(-1);
    if (last && last.dateKey === date.dateKey) {
      last.events.push(event);
    } else {
      groups.push({ dateKey: date.dateKey, label: date.longDate, events: [event] });
    }
  }
  return groups;
}

/** "Coming up" schedule for the selected city, grouped by day, with "Show more". */
export function UpcomingEvents({ cities, initialCityCode, initialPage }: UpcomingEventsProps) {
  const t = useTranslations("Home");
  const { cityCode, openPicker } = useHomeCity(initialCityCode);
  const query = useUpcomingEvents({ cityCode, initialPage, initialCityCode });

  const events = query.data?.pages.flatMap((page) => page.items) ?? [];
  const total = query.data?.pages.at(-1)?.meta.total ?? 0;
  const groups = useDayGroups(events);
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

      {groups.length > 0 && (
        <ol className="flex flex-col gap-xl">
          {groups.map((group) => (
            <li key={group.dateKey} className="flex flex-col gap-sm">
              <h3 className="text-label-lg text-ink">{group.label}</h3>
              <ul className="-mx-margin-mobile divide-y divide-border md:mx-0">
                {group.events.map((event) => (
                  <li key={event.id}>
                    <EventRow event={event} />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      )}

      {events.length > 0 && (
        <div className="flex flex-col items-start gap-md">
          <p className="text-body-sm text-ink-subtle">
            {t("shownCount", { shown: events.length, total })}
          </p>
          {query.isFetchNextPageError ? (
            <InlineError
              message={t("loadMoreError")}
              action={
                <Button
                  variant="secondary"
                  disabled={query.isFetchingNextPage}
                  onClick={() => query.fetchNextPage()}
                >
                  {query.isFetchingNextPage ? t("retrying") : t("retry")}
                </Button>
              }
            />
          ) : (
            query.hasNextPage && (
              <Button
                variant="secondary"
                disabled={query.isFetchingNextPage}
                onClick={() => query.fetchNextPage()}
              >
                {query.isFetchingNextPage ? t("loadingMore") : t("showMore")}
              </Button>
            )
          )}
        </div>
      )}
    </section>
  );
}
