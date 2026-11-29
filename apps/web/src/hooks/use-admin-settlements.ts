"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { isMockApiDomain } from "@/config/api";
import {
  mockApproveSettlement,
  mockConfirmPayout,
  mockGetSettlementDetail,
  mockHoldSettlement,
  mockListSettlements,
  mockReleaseHoldSettlement,
  mockUpdateAccountantNotes,
} from "@/mocks/admin-settlements.mock";
import {
  addAdminSettlementNote,
  approveAdminSettlement,
  confirmAdminSettlementPayout,
  getAdminSettlement,
  holdAdminSettlement,
  listAdminSettlements,
  releaseAdminSettlementHold,
  type ConfirmPayoutPayload,
  type SettlementListQuery,
} from "@/services/admin-settlements-service";
import type { SettlementDetailDto } from "@/types/admin";

/** Settlements come from Analytics unless the `admin-settlements` domain is mocked. */
const isMocked = () => isMockApiDomain("admin-settlements");
import { retryOnServerError } from "./use-org-membership";
import { QUERY_KEYS } from "./query-keys";

/** One page of the settlements queue (TASK 10). */
export function useSettlements(query: SettlementListQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.adminSettlements(JSON.stringify(query)),
    queryFn: async ({ signal }) => {
      if (!isMocked()) return listAdminSettlements(query, signal);
      const res = await mockListSettlements(query, signal);
      if (!res.data) {
        throw new Error("Failed to fetch settlements");
      }
      return res.data;
    },
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Single settlement detail for drawer or full detail page (TASK 10 / 11). */
export function useSettlement(id: string | null) {
  return useQuery<SettlementDetailDto | null>({
    queryKey: id ? QUERY_KEYS.adminSettlement(id) : ["admin", "settlement", "empty"],
    queryFn: async ({ signal }) => {
      if (!id) return null;
      if (!isMocked()) return getAdminSettlement(id, signal);
      const res = await mockGetSettlementDetail(id, signal);
      if (!res.data) {
        throw new Error("Failed to fetch settlement detail");
      }
      return res.data;
    },
    enabled: Boolean(id),
    retry: retryOnServerError,
  });
}

/** Alias for useSettlement with explicit detail naming (TASK 11). */
export const useSettlementDetail = useSettlement;

/** Approve and lock settlement revenue calculations (TASK 11). */
export function useApproveSettlement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      if (!isMocked()) return approveAdminSettlement(id);
      const res = await mockApproveSettlement(id);
      return res.data;
    },
    onSuccess: (_data, id) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "settlements"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminSettlement(id) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(id) });
    },
  });
}

/** Place settlement payout on hold with a mandatory reason (TASK 11). */
export function useHoldSettlement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, reason }: { id: string; reason: string }) => {
      if (!isMocked()) return holdAdminSettlement(id, reason);
      const res = await mockHoldSettlement(id, reason);
      return res.data;
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "settlements"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminSettlement(variables.id) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.id) });
    },
  });
}

/** Release settlement payout hold (TASK 11). */
export function useReleaseHoldSettlement() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, note }: { id: string; note?: string }) => {
      if (!isMocked()) return releaseAdminSettlementHold(id);
      const res = await mockReleaseHoldSettlement(id, note);
      return res.data;
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "settlements"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminSettlement(variables.id) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.id) });
    },
  });
}

/** Confirm payout disbursement to organizer bank account (TASK 11). */
export function useConfirmPayout() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: ConfirmPayoutPayload }) => {
      if (!isMocked()) return confirmAdminSettlementPayout(id, payload);
      const res = await mockConfirmPayout(id, payload);
      return res.data;
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: ["admin", "settlements"] });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminSettlement(variables.id) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.id) });
    },
  });
}

/** Update accountant internal notes (TASK 11). */
export function useUpdateSettlementNotes() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, notes }: { id: string; notes: string }) => {
      if (!isMocked()) return addAdminSettlementNote(id, notes);
      const res = await mockUpdateAccountantNotes(id, notes);
      return res.data;
    },
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminSettlement(variables.id) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.id) });
    },
  });
}
