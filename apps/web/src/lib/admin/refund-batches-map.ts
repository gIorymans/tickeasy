import type { RefundBatchProgressApi } from "@/types/admin-api";
import type { RefundBatchItemView, RefundBatchView } from "@/types/admin-refund-batches";

const PENDING_STATUSES: readonly RefundBatchItemView["status"][] = [
  "PENDING",
  "WAITING_EXISTING_REFUND",
  "PROCESSING",
  "WAITING_PROVIDER_CONFIRMATION",
  "RETRY_SCHEDULED",
];

export function toRefundBatchView(batch: RefundBatchProgressApi): RefundBatchView {
  return {
    ...batch,
    items: batch.items.map((item) => ({
      ...item,
      retryable: item.status === "ACTION_REQUIRED",
    })),
    finishedItems: batch.succeededItems,
  };
}

export function isItemStillProcessing(status: RefundBatchItemView["status"]): boolean {
  return PENDING_STATUSES.includes(status);
}

export function retryPendingAfter(batch: RefundBatchView, itemId: string): boolean {
  const item = batch.items.find((entry) => entry.itemId === itemId);
  if (!item) return true;
  return isItemStillProcessing(item.status);
}
