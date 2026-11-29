import { API_PATHS } from "@/config/api";
import { isItemStillProcessing, toRefundBatchView } from "@/lib/admin/refund-batches-map";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import { readContract } from "@/lib/api/contract";
import {
  refundBatchItemApiSchema,
  refundBatchProgressApiSchema,
  type RefundBatchProgressApi,
} from "@/types/admin-api";
import type { RefundBatchView } from "@/types/admin-refund-batches";

export const REFUND_BATCH_POLL_MS = 1_500;
export const REFUND_BATCH_POLL_TIMEOUT_MS = 60_000;

const batchPath = (id: string) => `${API_PATHS.adminRefundBatches}/${encodeURIComponent(id)}`;

async function loadRaw(id: string, signal?: AbortSignal): Promise<RefundBatchProgressApi> {
  const response = await apiRequest<unknown>(batchPath(id), { signal });
  return readContract(refundBatchProgressApiSchema, response.data, "refund-batch");
}

export async function loadAdminRefundBatch(
  id: string,
  signal?: AbortSignal,
): Promise<RefundBatchView> {
  return toRefundBatchView(await loadRaw(id, signal));
}

export async function loadAdminRefundBatchByRequest(
  refundRequestId: string,
  signal?: AbortSignal,
): Promise<RefundBatchView | null> {
  try {
    const response = await apiRequest<unknown>(
      `${API_PATHS.adminRefundBatches}?refundRequestId=${encodeURIComponent(refundRequestId)}`,
      { signal },
    );
    return toRefundBatchView(
      readContract(refundBatchProgressApiSchema, response.data, "refund-batch-by-request"),
    );
  } catch (error) {
    if (isApiError(error) && error.code === API_ERROR_CODES.refundBatchNotFound) return null;
    throw error;
  }
}

export async function retryAdminRefundBatchItem(
  batchId: string,
  itemId: string,
  idempotencyKey: string,
): Promise<RefundBatchView> {
  const response = await apiRequest<unknown>(
    `${batchPath(batchId)}/items/${encodeURIComponent(itemId)}/retry`,
    { method: "POST", headers: { "Idempotency-Key": idempotencyKey } },
  );
  readContract(refundBatchItemApiSchema, response.data, "refund-batch-retry");
  let latest = await loadRaw(batchId);
  const deadline = Date.now() + REFUND_BATCH_POLL_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const item = latest.items.find((entry) => entry.itemId === itemId);
    if (!item || !isItemStillProcessing(item.status)) break;
    await new Promise((resolve) => setTimeout(resolve, REFUND_BATCH_POLL_MS));
    latest = await loadRaw(batchId);
  }
  return toRefundBatchView(latest);
}
