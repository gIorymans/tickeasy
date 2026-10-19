import { useTranslations } from "next-intl";
import { EventRowsSkeleton } from "@/components/events/event-rows-skeleton";

// Static blocks in the `border` colour; no shimmer (DESIGN.md Motion).

/** Placeholder for the upcoming list while its first page loads. */
export function UpcomingEventsSkeleton() {
  const t = useTranslations("Home");
  return <EventRowsSkeleton label={t("upcomingLoading")} />;
}

/** Placeholder for the quick search block while the remembered city is read. */
export function QuickSearchSkeleton() {
  return (
    <div aria-hidden className="grid gap-md md:grid-cols-[minmax(0,1fr)_240px_auto] md:items-end">
      <div className="flex flex-col gap-xs">
        <div className="h-lg w-[80px] rounded-sm bg-border" />
        <div className="h-3xl rounded-sm bg-border" />
      </div>
      <div className="flex flex-col gap-xs">
        <div className="h-lg w-[80px] rounded-sm bg-border" />
        <div className="h-3xl rounded-sm bg-border" />
      </div>
      <div className="h-3xl rounded-sm bg-border md:w-[140px]" />
    </div>
  );
}
