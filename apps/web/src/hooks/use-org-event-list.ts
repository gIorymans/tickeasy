"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useState } from "react";
import { useOrgWorkspace } from "@/components/organization/org-workspace-context";
import { groupOrgEvents, normalizeEventName, type OrgEventFilter } from "@/lib/organization/event-list";
import { fetchOrgEventList } from "@/services/org-workspace-service";
import { QUERY_KEYS } from "./query-keys";
import { retryOnServerError } from "./use-org-membership";

/** Owns ledger loading, name search, status counts and action-first grouping. */
export function useOrgEventList() {
  const locale = useLocale();
  const { membership, can } = useOrgWorkspace();
  const [filter, setFilter] = useState<OrgEventFilter>("all");
  const [keyword, setKeyword] = useState("");
  const [now] = useState(() => new Date());
  const query = useQuery({
    queryKey: QUERY_KEYS.orgEventList(locale, membership.membershipId, membership.role),
    queryFn: ({ signal }) => fetchOrgEventList(locale, signal),
    staleTime: 30_000,
    retry: retryOnServerError,
  });
  const events = query.data ?? [];
  const normalized = normalizeEventName(keyword);
  const matching = events.filter((event) => normalizeEventName(event.name).includes(normalized));
  const filtered = matching.filter((event) => filter === "all" || event.state === filter);
  const groups = groupOrgEvents(filtered, can("viewFinance"), now);
  const resetFilters = () => { setFilter("all"); setKeyword(""); };
  return { query, events, matching, filtered, groups, keyword, setKeyword, filter, setFilter, resetFilters, now };
}
