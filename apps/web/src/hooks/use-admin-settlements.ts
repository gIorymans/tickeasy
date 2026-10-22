"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  mockGetSettlementDetail,
  mockListSettlements,
  type SettlementListQuery,
} from "@/mocks/admin-settlements.mock";
import { retryOnServerError } from "./use-org-membership";
import { QUERY_KEYS } from "./query-keys";

/** One page of the settlements queue (TASK 10). */
export function useSettlements(query: SettlementListQuery) {
  return useQuery({
    queryKey: QUERY_KEYS.adminSettlements(JSON.stringify(query)),
    queryFn: async ({ signal }) => {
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

/** Single settlement detail for drawer or review (TASK 10 / 11). */
export function useSettlement(id: string | null) {
  return useQuery({
    queryKey: id ? QUERY_KEYS.adminSettlement(id) : ["admin", "settlement", "empty"],
    queryFn: async ({ signal }) => {
      if (!id) return null;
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
