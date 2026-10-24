import { useTranslations } from "next-intl";

// Static blocks in the `border` colour; no shimmer or spinner (DESIGN.md Motion).

/** Placeholder shaped like the ticket: the QR stub first on phones, on the right on desktop. */
export function TicketDetailSkeleton() {
  const t = useTranslations("TicketDetail");

  return (
    <div role="status" className="flex flex-col gap-xl lg:w-3/4">
      <span className="sr-only">{t("loading")}</span>
      <div aria-hidden className="flex flex-col gap-sm">
        <div className="h-lg w-1/4 rounded-sm bg-border" />
        <div className="h-xl w-2/3 rounded-sm bg-border" />
      </div>
      <div aria-hidden className="flex flex-col rounded-md bg-surface md:flex-row-reverse">
        <div className="flex justify-center p-[20px]">
          <div className="aspect-square w-[328px] max-w-full bg-border" />
        </div>
        <div className="flex flex-1 flex-col gap-md border-t border-border p-[20px] md:border-t-0 md:border-r">
          <div className="h-xl w-1/3 rounded-sm bg-border" />
          <div className="h-lg w-2/3 rounded-sm bg-border" />
          <div className="h-lg w-1/2 rounded-sm bg-border" />
          <div className="h-lg w-3/4 rounded-sm bg-border" />
        </div>
      </div>
    </div>
  );
}
