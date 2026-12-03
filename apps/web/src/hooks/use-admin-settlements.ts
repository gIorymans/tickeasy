"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addAdminSettlementNote,
  approveAdminSettlement,
  createAdminSettlementExport,
  holdAdminSettlement,
  loadAdminEventOptions,
  loadAdminOrganizerOptions,
  loadAdminSettlement,
  loadAdminSettlements,
  recordAdminSettlementPayout,
  releaseAdminSettlementHold,
} from "@/services/admin-finance-service";
import { downloadFileFromUrl } from "@/lib/organization/attendees-csv";
import type {
  ConfirmPayoutPayload,
  SettlementDetailDto,
  SettlementListQuery,
} from "@/types/admin";
import { retryOnServerError } from "./use-org-membership";
import { QUERY_KEYS } from "./query-keys";

/** Real organizer filter options loaded from `/admin/organizations`. */
export function useSettlementOrganizerOptions() {
  return useQuery({
    queryKey: ["admin", "finance-filter-organizers"],
    queryFn: ({ signal }) => loadAdminOrganizerOptions(signal),
    staleTime: 5 * 60_000,
    retry: retryOnServerError,
  });
}

/** Real event filter options loaded from `/admin/events`. */
export function useSettlementEventOptions() {
  return useQuery({
    queryKey: ["admin", "finance-filter-events"],
    queryFn: ({ signal }) => loadAdminEventOptions(signal),
    staleTime: 5 * 60_000,
    retry: retryOnServerError,
  });
}

/** One page of the settlements queue (TASK 10). */
export function useSettlements(query: SettlementListQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.adminSettlements(JSON.stringify(query)),
    queryFn: ({ signal }) => loadAdminSettlements(query, signal),
    placeholderData: keepPreviousData,
    retry: retryOnServerError,
  });
}

/** Single settlement detail for drawer or full detail page (TASK 10 / 11). */
export function useSettlement(id: string | null) {
  return useQuery<SettlementDetailDto | null>({
    queryKey: id ? QUERY_KEYS.adminSettlement(id) : ["admin", "settlement", "empty"],
    queryFn: ({ signal }) => {
      if (!id) return null;
      return loadAdminSettlement(id, signal);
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
    mutationFn: (id: string) => approveAdminSettlement(id),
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
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      holdAdminSettlement(id, reason),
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
    mutationFn: ({ id, note }: { id: string; note?: string }) =>
      releaseAdminSettlementHold(id, note),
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
    mutationFn: ({ id, payload }: { id: string; payload: ConfirmPayoutPayload }) =>
      recordAdminSettlementPayout(id, payload),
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
    mutationFn: ({ id, notes }: { id: string; notes: string }) =>
      addAdminSettlementNote(id, notes),
    onSuccess: (_data, variables) => {
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminSettlement(variables.id) });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.adminAuditLog(variables.id) });
    },
  });
}

export function useSettlementExport() {
  return useMutation({
    mutationFn: async (filters: {
      status?: SettlementListQuery["status"] | null;
      organizer?: string | null;
      event?: string | null;
      keyword?: string | null;
    }) => {
      const result = await createAdminSettlementExport(filters);
      downloadFileFromUrl(result.fileName, result.downloadUrl);
      return result.rowCount;
    },
  });
}
