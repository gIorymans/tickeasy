import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { TicketDisplayStatus } from "@/types/ticket";

// DESIGN.md status tags: `status-tag-valid`, `status-tag-locked`, `status-tag-used` (also for an
// expired ticket, as on the QR frame) and `status-tag-voided` (cancelled or refunded).
const TAG_CLASS: Record<TicketDisplayStatus, string> = {
  valid: "bg-success-surface text-success",
  locked: "bg-info-surface text-info",
  used: "bg-neutral text-ink-muted",
  expired: "bg-neutral text-ink-muted",
  cancelled: "bg-danger-surface text-danger",
  refunded: "bg-danger-surface text-danger",
};

/** Text status tag of one ticket; never a colour alone. */
export function TicketStatusTag({ status }: { status: TicketDisplayStatus }) {
  const t = useTranslations("MyTickets.status");

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center whitespace-nowrap rounded-sm px-[6px] py-xs text-label-sm",
        TAG_CLASS[status],
      )}
    >
      {t(status)}
    </span>
  );
}
