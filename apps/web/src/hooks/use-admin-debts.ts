"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isMockApiDomain } from "@/config/api";
import { mockGetDebtDetail, mockListDebts, mockRecordDebtPayment } from "@/mocks/admin-debts.mock";
import {
  getAdminDebt,
  listAdminDebts,
  recordAdminDebtPayment,
  type DebtListQuery,
  type RecordDebtPaymentPayload,
} from "@/services/admin-settlements-service";

/** Debts come from Analytics unless the `admin-settlements` domain is mocked. */
const isMocked = () => isMockApiDomain("admin-settlements");
import type { DebtDetailDto } from "@/types/admin";
import { retryOnServerError } from "./use-org-membership";
import { QUERY_KEYS } from "./query-keys";

/** One page of the debts queue (TASK 12). */
export function useDebts(query: DebtListQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.adminDebts(JSON.stringify(query)),
    queryFn: async ({ signal }) => {
      if (!isMocked()) return listAdminDebts(query, signal);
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
      if (!isMocked()) return getAdminDebt(id, signal);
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
      if (!isMocked()) return recordAdminDebtPayment(id, payload);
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
