import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { CancellationRefundState } from "@/types/ticket";

// DESIGN.md status tags, with the colour of the data's real state: refunded is a success, a failed
// refund an error, one still on its way is information like a QR code not open yet.
const TAG_CLASS: Record<CancellationRefundState, string> = {
  pending: "bg-info-surface text-info",
  superseded: "bg-info-surface text-info",
  refunded: "bg-success-surface text-success",
  failed: "bg-danger-surface text-danger",
  none: "bg-neutral text-ink-muted",
};

/** "Đang hoàn", "Đã hoàn", "Thất bại": always text, never a colour alone. */
export function RefundStateTag({ state }: { state: CancellationRefundState }) {
  const t = useTranslations("CancelTicket.status.tag");

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-sm px-[6px] py-xs text-label-sm",
        TAG_CLASS[state],
      )}
    >
      {t(state)}
    </span>
  );
}
