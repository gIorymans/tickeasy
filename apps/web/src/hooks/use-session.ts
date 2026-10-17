"use client";

import { useQuery } from "@tanstack/react-query";
import { fetchCurrentAccount } from "@/services/session-service";
import type { Account } from "@/types/account";
import { QUERY_KEYS } from "./query-keys";

export type SessionState =
  | { status: "loading"; account: null }
  | { status: "guest"; account: null }
  | { status: "authenticated"; account: Account };

/**
 * Current buyer session. Session-ended errors are handled globally by the query
 * cache (redirect to sign-in), so any error here is treated as a guest view.
 */
export function useSession(): SessionState {
  const query = useQuery({
    queryKey: QUERY_KEYS.session,
    queryFn: fetchCurrentAccount,
    staleTime: 5 * 60_000,
    retry: false,
  });

  if (query.isPending) return { status: "loading", account: null };
  if (query.data) return { status: "authenticated", account: query.data };
  return { status: "guest", account: null };
}
