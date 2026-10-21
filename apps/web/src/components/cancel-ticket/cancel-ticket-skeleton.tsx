import { useTranslations } from "next-intl";

// Static blocks in the `border` colour; no shimmer or spinner (DESIGN.md Motion).

/** Placeholder of the tickets and the refund figures while the gateway answers. */
export function CancelContentSkeleton() {
  const t = useTranslations("CancelTicket");

  return (
    <div role="status" className="flex flex-col gap-2xl lg:grid lg:grid-cols-12 lg:gap-x-gutter-desktop">
      <span className="sr-only">{t("loading")}</span>
      <div aria-hidden className="flex flex-col gap-md lg:col-span-7">
        <div className="h-xl w-1/3 rounded-sm bg-border" />
        <div className="-mx-margin-mobile flex flex-col gap-md bg-surface p-lg md:mx-0">
          <div className="h-lg w-1/2 rounded-sm bg-border" />
          <div className="h-lg w-2/3 rounded-sm bg-border" />
        </div>
      </div>
      <div aria-hidden className="flex flex-col gap-md lg:col-span-5">
        <div className="h-xl w-1/3 rounded-sm bg-border" />
        <div className="-mx-margin-mobile flex flex-col gap-md bg-surface p-lg md:mx-0 md:p-xl">
          <div className="h-lg w-full rounded-sm bg-border" />
          <div className="h-lg w-full rounded-sm bg-border" />
          <div className="h-xl w-full rounded-sm bg-border" />
          <div className="h-3xl w-1/2 rounded-sm bg-border" />
        </div>
      </div>
    </div>
  );
}

/** Placeholder of the whole screen, header included, while the ticket loads. */
export function CancelTicketSkeleton() {
  return (
    <div className="flex flex-col gap-2xl">
      <div aria-hidden className="flex flex-col gap-sm">
        <div className="h-lg w-1/4 rounded-sm bg-border" />
        <div className="h-xl w-1/2 rounded-sm bg-border" />
        <div className="h-lg w-2/3 rounded-sm bg-border" />
      </div>
      <CancelContentSkeleton />
    </div>
  );
}
