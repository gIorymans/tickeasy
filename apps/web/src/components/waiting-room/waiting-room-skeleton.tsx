import { useTranslations } from "next-intl";

// Static blocks in the `border` colour; no shimmer or spinner (DESIGN.md Motion, waiting room).

/** Placeholder shaped like the header and the position block while the buyer joins the queue. */
export function WaitingRoomSkeleton() {
  const t = useTranslations("WaitingRoom");

  return (
    <div role="status" className="flex flex-col gap-xl">
      <span className="sr-only">{t("joining")}</span>
      <div aria-hidden className="flex flex-col gap-sm">
        <div className="h-lg w-1/3 rounded-sm bg-border" />
        <div className="h-xl w-full rounded-sm bg-border" />
        <div className="h-xl w-2/3 rounded-sm bg-border" />
        <div className="h-lg w-1/2 rounded-sm bg-border" />
      </div>
      <div aria-hidden className="flex flex-col gap-lg bg-surface p-xl">
        <div className="h-2xl w-1/3 rounded-sm bg-border" />
        <div className="h-lg w-1/2 rounded-sm bg-border" />
        <div className="h-xs w-full rounded-sm bg-border" />
        <div className="h-lg w-full rounded-sm bg-border" />
      </div>
    </div>
  );
}
