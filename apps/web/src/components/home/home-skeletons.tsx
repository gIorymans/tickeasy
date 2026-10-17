import { useTranslations } from "next-intl";

// Static blocks in the `border` colour; no shimmer (DESIGN.md Motion).

const SKELETON_ROWS = 3;

/** Placeholder for the upcoming list while its first page loads. */
export function UpcomingEventsSkeleton() {
  const t = useTranslations("Home");

  return (
    <div role="status" className="-mx-margin-mobile flex flex-col gap-px md:mx-0">
      <span className="sr-only">{t("upcomingLoading")}</span>
      {Array.from({ length: SKELETON_ROWS }, (_, index) => (
        <div
          key={index}
          aria-hidden
          className="grid grid-cols-[64px_112px_minmax(0,1fr)] gap-md bg-surface p-lg md:grid-cols-[64px_200px_minmax(0,1fr)] md:gap-lg"
        >
          <div className="h-[76px] rounded-sm bg-border" />
          <div className="aspect-video rounded-md bg-border" />
          <div className="flex flex-col gap-sm">
            <div className="h-lg w-full rounded-sm bg-border" />
            <div className="h-lg w-2/3 rounded-sm bg-border" />
          </div>
        </div>
      ))}
    </div>
  );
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
