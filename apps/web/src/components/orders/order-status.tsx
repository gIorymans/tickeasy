import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { BuyerOrderStatus, OrderRefundStatus } from "@/types/order";

const STATUS_CLASS: Record<BuyerOrderStatus, string> = {
  DRAFT: "bg-neutral text-ink-muted",
  PENDING_PAYMENT: "bg-warning-surface text-warning",
  PAID: "bg-success-surface text-success",
  CANCELLATION_PENDING: "bg-warning-surface text-warning",
  CANCELLED: "bg-danger-surface text-danger",
};

/** Separate order and refund labels prevent a partial refund being mistaken for full repayment. */
export function OrderStatus({
  status,
  refundStatus,
}: {
  status: BuyerOrderStatus;
  refundStatus: OrderRefundStatus;
}) {
  const t = useTranslations("Orders");
  return (
    <div className="flex flex-wrap items-center gap-sm">
      <span
        className={cn(
          "rounded-sm px-sm py-xs text-label-sm",
          STATUS_CLASS[status],
        )}
      >
        {t(`status.${status}`)}
      </span>
      {refundStatus !== "NONE" && (
        <span className="rounded-sm bg-info-surface px-sm py-xs text-label-sm text-info">
          {t(`refundStatus.${refundStatus}`)}
        </span>
      )}
    </div>
  );
}
