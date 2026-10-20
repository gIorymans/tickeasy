import { useTranslations } from "next-intl";

// Static blocks in the `border` colour; no shimmer or spinner (DESIGN.md Motion).

/** Placeholder shaped like the event header, the ticket list and the order summary. */
export function BookingSkeleton() {
  const t = useTranslations("Booking");

  return (
    <div role="status" className="flex flex-col gap-2xl">
      <span className="sr-only">{t("loading")}</span>
      <div aria-hidden className="flex flex-col gap-sm">
        <div className="h-xl w-full rounded-sm bg-border md:w-2/3" />
        <div className="h-lg w-1/2 rounded-sm bg-border" />
        <div className="h-lg w-1/3 rounded-sm bg-border" />
      </div>
      <div aria-hidden className="grid gap-2xl lg:grid-cols-12 lg:gap-gutter-desktop">
        <div className="flex flex-col gap-lg lg:col-span-8">
          <div className="h-lg w-1/4 rounded-sm bg-border" />
          {[0, 1, 2].map((item) => (
            <div key={item} className="flex items-center justify-between gap-lg bg-surface p-lg">
              <div className="flex flex-1 flex-col gap-sm">
                <div className="h-lg w-1/2 rounded-sm bg-border" />
                <div className="h-md w-1/3 rounded-sm bg-border" />
              </div>
              <div className="h-tap-min w-[132px] rounded-sm bg-border" />
            </div>
          ))}
        </div>
        <div className="hidden flex-col gap-lg rounded-md bg-surface p-[20px] lg:col-span-4 lg:flex">
          <div className="h-lg w-1/2 rounded-sm bg-border" />
          <div className="h-md w-full rounded-sm bg-border" />
          <div className="h-3xl w-full rounded-sm bg-border" />
        </div>
      </div>
    </div>
  );
}
