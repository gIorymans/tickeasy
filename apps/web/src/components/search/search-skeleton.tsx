import { useTranslations } from "next-intl";
import { EventRowsSkeleton } from "@/components/events/event-rows-skeleton";

// Static blocks in the `border` colour; no shimmer (DESIGN.md Motion).

/** Placeholder for the search screen while the query string and first results are read. */
export function SearchScreenSkeleton() {
  const t = useTranslations("Search");

  return (
    <div className="grid gap-xl lg:grid-cols-12 lg:gap-gutter-desktop">
      <div aria-hidden className="flex flex-col gap-sm lg:col-span-3 lg:gap-xl">
        <div className="flex flex-col gap-xs">
          <div className="h-lg w-[80px] rounded-sm bg-border" />
          <div className="h-3xl rounded-sm bg-border" />
        </div>
        <div className="flex gap-sm lg:hidden">
          <div className="h-[36px] w-[96px] rounded-sm bg-border" />
          <div className="h-[36px] w-[80px] rounded-sm bg-border" />
          <div className="h-[36px] w-[112px] rounded-sm bg-border" />
        </div>
        <div className="hidden flex-col gap-xl lg:flex">
          <div className="h-3xl rounded-sm bg-border" />
          <div className="h-[120px] rounded-sm bg-border" />
          <div className="h-[120px] rounded-sm bg-border" />
        </div>
      </div>
      <div className="flex flex-col gap-lg lg:col-span-9">
        <div aria-hidden className="h-lg w-[160px] rounded-sm bg-border" />
        <EventRowsSkeleton label={t("loading")} />
      </div>
    </div>
  );
}
