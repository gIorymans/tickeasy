"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  approveRefundRequest,
  getAdminRefundRequest,
  listAdminRefundRequests,
  rejectRefundRequest,
  type AdminRefundRequestQuery,
} from "@/services/refund-request-service";

const ROOT = ["admin", "refund-requests"] as const;

/** Queue page of one status; keeps the previous page on screen while the next one loads. */
export function useAdminRefundRequests(query: AdminRefundRequestQuery) {
  return useQuery({
    queryKey: [...ROOT, "list", query],
    queryFn: ({ signal }) => listAdminRefundRequests(query, signal),
    placeholderData: keepPreviousData,
  });
}

export function useAdminRefundRequest(refundRequestId: string) {
  return useQuery({
    queryKey: [...ROOT, "detail", refundRequestId],
    queryFn: ({ signal }) => getAdminRefundRequest(refundRequestId, signal),
    retry: false,
  });
}

/** Approve or reject; both refresh the queue and the detail. Never retried automatically. */
export function useDecideRefundRequest(refundRequestId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (decision: { kind: "approve"; note: string } | { kind: "reject"; reason: string }) =>
      decision.kind === "approve"
        ? approveRefundRequest(refundRequestId, decision.note)
        : rejectRefundRequest(refundRequestId, decision.reason),
    onSuccess: (updated) => {
      client.setQueryData([...ROOT, "detail", refundRequestId], updated);
      return client.invalidateQueries({ queryKey: [...ROOT, "list"] });
    },
  });
}
