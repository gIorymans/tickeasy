import { useTranslations } from "next-intl";

// Static blocks in the `border` colour; no shimmer or spinner (DESIGN.md Motion).

/** Placeholder shaped like two ticket stubs. */
export function MyTicketsSkeleton() {
  const t = useTranslations("MyTickets");

  return (
    <div role="status" className="flex flex-col gap-xl">
      <span className="sr-only">{t("loading")}</span>
      {[0, 1].map((index) => (
        <div key={index} aria-hidden className="flex flex-col rounded-md bg-surface md:flex-row">
          <div className="flex flex-1 gap-lg p-[20px]">
            <div className="h-4xl w-4xl shrink-0 rounded-sm bg-border" />
            <div className="flex flex-1 flex-col gap-sm">
              <div className="h-lg w-3/4 rounded-sm bg-border" />
              <div className="h-lg w-1/2 rounded-sm bg-border" />
              <div className="h-md w-2/3 rounded-sm bg-border" />
            </div>
          </div>
          <div className="flex flex-col gap-sm border-t border-border p-[20px] md:w-2/5 md:border-t-0 md:border-l">
            <div className="h-md w-1/3 rounded-sm bg-border" />
            <div className="h-lg w-2/3 rounded-sm bg-border" />
          </div>
        </div>
      ))}
    </div>
  );
}
