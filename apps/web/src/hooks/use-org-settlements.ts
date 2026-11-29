"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useOrgWorkspace } from "@/components/organization/org-workspace-context";
import type { AppLocale } from "@/i18n/routing";
import {
  fetchEventSettlementId, fetchOrgDebtPayments, fetchOrgSettlement, fetchOrgSettlements, submitOrgDebtPayment, type SettlementReference,
} from "@/services/org-settlements-service";
import type { OrgDebtPaymentInput } from "@/types/org-settlements";
import { retryOnServerError } from "./use-org-membership";

/** Membership and role are part of every key so financial data never crosses accounts. */
function useFinanceScope() {
  const { membership, can } = useOrgWorkspace();
  return { scope: [membership.organization.id, membership.membershipId, membership.role] as const, enabled: can("viewFinance") };
}

export function useOrgSettlements() {
  const locale = useLocale() as AppLocale;
  const { scope, enabled } = useFinanceScope();
  return useQuery({
    queryKey: ["org-settlements", ...scope, locale],
    queryFn: ({ signal }) => fetchOrgSettlements(locale, signal),
    enabled,
    retry: retryOnServerError,
  });
}

/** Finance access is checked again by Analytics, including for CSV downloads. */
export function useOrgSettlement(reference: SettlementReference) {
  const locale = useLocale() as AppLocale;
  const { scope, enabled } = useFinanceScope();
  return useQuery({
    queryKey: ["org-settlement", reference, ...scope, locale],
    queryFn: ({ signal }) => fetchOrgSettlement(reference, locale, signal),
    enabled,
    retry: retryOnServerError,
  });
}

/** Whether Analytics already prepared the event's settlement; never asked without finance access. */
export function useOrgEventHasSettlement(eventId: string) {
  const { scope, enabled } = useFinanceScope();
  const query = useQuery({
    queryKey: ["org-event-settlement-id", eventId, ...scope],
    queryFn: ({ signal }) => fetchEventSettlementId(eventId, signal),
    enabled,
    retry: retryOnServerError,
  });
  return Boolean(query.data);
}

export function useOrgDebtPayments(debtId: string) {
  const { scope, enabled } = useFinanceScope();
  return useQuery({
    queryKey: ["org-debt-payments", debtId, ...scope],
    queryFn: ({ signal }) => fetchOrgDebtPayments(debtId, signal),
    enabled,
    retry: retryOnServerError,
  });
}

/** Reports a transfer, then refreshes the payments and every settlement view that shows the debt. */
export function useSubmitDebtPayment(debtId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: OrgDebtPaymentInput) => submitOrgDebtPayment(debtId, input),
    onSettled: () => Promise.all([
      client.invalidateQueries({ queryKey: ["org-debt-payments", debtId] }),
      client.invalidateQueries({ queryKey: ["org-settlement"] }),
      client.invalidateQueries({ queryKey: ["org-settlements"] }),
    ]),
  });
}
