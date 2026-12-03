"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  loadAdminDebt,
  loadAdminDebts,
  recordAdminDebtPayment,
  rejectAdminDebtPayment,
  verifyAdminDebtPayment,
} from "@/services/admin-finance-service";
import type { DebtDetailDto, DebtListQuery, RecordDebtPaymentPayload } from "@/types/admin";
import { retryOnServerError } from "./use-org-membership";
import { QUERY_KEYS } from "./query-keys";

/** One page of the debts queue (TASK 12). */
export function useDebts(query: DebtListQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.adminDebts(JSON.stringify(query)),
    queryFn: ({ signal }) => loadAdminDebts(query, signal),
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Single debt detail for drawer or full detail page (TASK 12). */
export function useDebt(id: string | null) {
  return useQuery<DebtDetailDto | null>({
    queryKey: id ? QUERY_KEYS.adminDebt(id) : ["admin", "debt", "empty"],
    queryFn: ({ signal }) => {
      if (!id) return null;
      return loadAdminDebt(id, signal);
    },
    enabled: Boolean(id),
    retry: retryOnServerError,
  });
}

/** Alias for useDebt with explicit detail naming (TASK 12). */
export const useDebtDetail = useDebt;

/** Record organizer repayment towards debt (TASK 12). */
export function useRecordDebtPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: RecordDebtPaymentPayload }) =>
      recordAdminDebtPayment(id, payload),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "debts"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminDebt(variables.id) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.id) });
    },
  });
}

export function useVerifyDebtPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: { debtId: string; paymentId: string }) =>
      verifyAdminDebtPayment(variables.paymentId),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "debts"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminDebt(variables.debtId) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.debtId) });
    },
  });
}

export function useRejectDebtPayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (variables: { debtId: string; paymentId: string; reason: string }) =>
      rejectAdminDebtPayment(variables.paymentId, variables.reason),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "debts"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminDebt(variables.debtId) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.debtId) });
    },
  });
}
