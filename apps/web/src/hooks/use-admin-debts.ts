"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isMockApiDomain } from "@/config/api";
import {
  mockGetDebtDetail,
  mockListDebts,
  mockRecordDebtPayment,
  type DebtListQuery,
  type RecordDebtPaymentPayload,
} from "@/mocks/admin-debts.mock";
import {
  loadAdminDebt,
  loadAdminDebts,
  recordAdminDebtPayment,
  rejectAdminDebtPayment,
  verifyAdminDebtPayment,
} from "@/services/admin-finance-service";
import type { DebtDetailDto, DebtListMeta, DebtRowDto } from "@/types/admin";
import { retryOnServerError } from "./use-org-membership";
import { QUERY_KEYS } from "./query-keys";

/** One page of the debts queue (TASK 12). Only the mock lists organizers for the filter. */
export function useDebts(query: DebtListQuery) {
  return useQuery<{ items: DebtRowDto[]; meta: DebtListMeta; filter_options?: { organizers: { id: string; name: string }[] } }>({
    queryKey: QUERY_KEYS.adminDebts(JSON.stringify(query)),
    queryFn: async ({ signal }) => {
      if (!isMockApiDomain("admin-debts")) {
        return loadAdminDebts(query, signal);
      }
      const res = await mockListDebts(query, signal);
      if (!res.data) {
        throw new Error("Failed to fetch debts");
      }
      return res.data;
    },
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Single debt detail for drawer or full detail page (TASK 12). */
export function useDebt(id: string | null) {
  return useQuery<DebtDetailDto | null>({
    queryKey: id ? QUERY_KEYS.adminDebt(id) : ["admin", "debt", "empty"],
    queryFn: async ({ signal }) => {
      if (!id) return null;
      if (!isMockApiDomain("admin-debts")) {
        return loadAdminDebt(id, signal);
      }
      const res = await mockGetDebtDetail(id, signal);
      if (!res.data) {
        throw new Error("Failed to fetch debt detail");
      }
      return res.data;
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
    mutationFn: async ({ id, payload }: { id: string; payload: RecordDebtPaymentPayload }) => {
      if (!isMockApiDomain("admin-debts")) {
        return recordAdminDebtPayment(id, payload);
      }
      const res = await mockRecordDebtPayment(id, payload);
      return res.data;
    },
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
    mutationFn: async (variables: { debtId: string; paymentId: string }) => {
      if (!isMockApiDomain("admin-debts")) {
        return verifyAdminDebtPayment(variables.paymentId);
      }
      return undefined;
    },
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
    mutationFn: async (variables: { debtId: string; paymentId: string; reason: string }) => {
      if (!isMockApiDomain("admin-debts")) {
        return rejectAdminDebtPayment(variables.paymentId, variables.reason);
      }
      return undefined;
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "debts"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminDebt(variables.debtId) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.debtId) });
    },
  });
}
