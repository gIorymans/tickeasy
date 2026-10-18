import { useTranslations } from "next-intl";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { cn } from "@/lib/cn";
import type { PurchaseBlock } from "@/lib/events/event-detail-state";

interface Notice {
  title: string;
  body: string;
  className: string;
}

/**
 * Notice text and colour for a block reason. Danger for cancellation, warning for paused
 * sales, info for a scheduled opening (DESIGN.md semantic colours); an ended event is a
 * neutral fact, so it sits on the surface. Sold out and closed sales have no notice: the
 * schedule and the purchase button already say so.
 */
function useNotice(block: PurchaseBlock | null): Notice | null {
  const t = useTranslations("EventDetail.notice");
  const { describeDate, formatTime } = useEventFormatters();

  switch (block?.reason) {
    case "CANCELLED":
      return { title: t("CANCELLED.title"), body: t("CANCELLED.body"), className: "bg-danger-surface" };
    case "SALE_PAUSED":
      return { title: t("SALE_PAUSED.title"), body: t("SALE_PAUSED.body"), className: "bg-warning-surface" };
    case "ENDED":
      return { title: t("ENDED.title"), body: t("ENDED.body"), className: "border border-border bg-surface" };
    case "NOT_OPEN":
      return {
        title: t("NOT_OPEN.title", {
          time: formatTime(block.opensAt),
          date: describeDate(block.opensAt).dayMonth,
        }),
        body: t("NOT_OPEN.body"),
        className: "bg-info-surface",
      };
    default:
      return null;
  }
}

interface EventStatusNoticeProps {
  block: PurchaseBlock | null;
  /** Organizer announcement sent with the cancellation, shown as written. */
  cancellationNotice: string | null;
}

/** Prominent notice for a cancelled, paused, ended or not-yet-on-sale event. */
export function EventStatusNotice({ block, cancellationNotice }: EventStatusNoticeProps) {
  const notice = useNotice(block);
  if (!notice) return null;

  return (
    <div role="status" className={cn("flex flex-col gap-xs p-lg text-ink", notice.className)}>
      <p className="text-label-lg">{notice.title}</p>
      {block?.reason === "CANCELLED" && cancellationNotice && (
        <p className="text-body-sm whitespace-pre-line">{cancellationNotice}</p>
      )}
      <p className="text-body-sm">{notice.body}</p>
    </div>
  );
}
