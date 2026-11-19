"use client";

import { useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { fetchCurrentAccount } from "@/services/session-service";
import type { Account } from "@/types/account";
import { QUERY_KEYS } from "./query-keys";

export type SessionState =
  | { status: "loading"; account: null }
  | { status: "guest"; account: null }
  | { status: "authenticated"; account: Account };

const subscribeNever = () => () => {};

/**
 * Current buyer session. Session-ended errors are handled globally by the query
 * cache (redirect to sign-in), so any error here is treated as a guest view.
 *
 * Stays "loading" until the component has hydrated: the server always renders the loading state,
 * while the query may already have answered when a later part of the page hydrates (the header
 * asks first), and a different first client render would break hydration.
 */
export function useSession(): SessionState {
  const isHydrated = useSyncExternalStore(subscribeNever, () => true, () => false);
  const query = useQuery({
    queryKey: QUERY_KEYS.session,
    queryFn: fetchCurrentAccount,
    staleTime: 5 * 60_000,
    retry: false,
  });

  if (!isHydrated || query.isPending) return { status: "loading", account: null };
  if (query.data) return { status: "authenticated", account: query.data };
  return { status: "guest", account: null };
}
