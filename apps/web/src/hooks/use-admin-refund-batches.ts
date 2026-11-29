"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isMockApiDomain } from "@/config/api";
import {
  loadAdminRefundBatch,
  loadAdminRefundBatchByRequest,
  retryAdminRefundBatchItem,
} from "@/services/admin-refund-batch-service";
import type { RefundBatchView } from "@/types/admin-refund-batches";
import { retryOnServerError } from "./use-org-membership";
import { QUERY_KEYS } from "./query-keys";

export function useRefundBatch(id: string | null) {
  return useQuery<RefundBatchView | null>({
    queryKey: id ? QUERY_KEYS.adminRefundBatch(id) : ["admin", "refund-batch", "empty"],
    queryFn: async ({ signal }) => {
      if (!id || isMockApiDomain("admin-refund-batches")) return null;
      return loadAdminRefundBatch(id, signal);
    },
    enabled: Boolean(id),
    retry: retryOnServerError,
  });
}

export function useRefundBatchByRequest(refundRequestId: string) {
  return useQuery<RefundBatchView | null>({
    queryKey: QUERY_KEYS.adminRefundBatchByRequest(refundRequestId),
    queryFn: async ({ signal }) => {
      if (isMockApiDomain("admin-refund-batches")) return null;
      return loadAdminRefundBatchByRequest(refundRequestId, signal);
    },
    enabled: Boolean(refundRequestId),
    retry: retryOnServerError,
  });
}

export function useRetryRefundBatchItem(batchId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (itemId: string) => {
      const idempotencyKey =
        typeof crypto !== "undefined" && "randomUUID" in crypto
          ? crypto.randomUUID()
          : `${Date.now()}-${itemId}`;
      return retryAdminRefundBatchItem(batchId, itemId, idempotencyKey);
    },
    onSuccess: (batch) => {
      queryClient.setQueryData(QUERY_KEYS.adminRefundBatch(batchId), batch);
    },
  });
}
