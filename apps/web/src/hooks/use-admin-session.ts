"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { getSessionEndReason } from "@/lib/auth/session-end-reason";
import { fetchCurrentPlatformStaff } from "@/services/admin-service";
import type { PlatformStaff } from "@/types/admin";
import { retryOnServerError } from "./use-org-membership";
import { QUERY_KEYS } from "./query-keys";

export type AdminAccess =
  | { status: "loading" }
  | { status: "signedOut" }
  /** Expired, revoked or locked: the global session watcher sends the admin to sign-in. */
  | { status: "sessionEnded" }
  | { status: "forbidden" }
  | { status: "error"; error: unknown; retry: () => void }
  | { status: "granted"; staff: PlatformStaff };

/**
 * The signed-in platform admin, read from the same query as the access check, so screens inside the
 * admin area get it without another request. Undefined until the staff record has loaded.
 */
export function useCurrentPlatformStaff(): PlatformStaff | undefined {
  const query = useQuery({
    queryKey: QUERY_KEYS.adminStaff,
    queryFn: ({ signal }) => fetchCurrentPlatformStaff(signal),
    staleTime: 60_000,
    retry: retryOnServerError,
  });
  return query.data;
}

/**
 * Access to the admin area for the signed-in account. The role is re-read on every page change,
 * so an account whose platform role was removed meets the 403 page on its next navigation.
 * @param pathname locale-free current path
 */
export function useAdminAccess(pathname: string): AdminAccess {
  const query = useQuery({
    queryKey: QUERY_KEYS.adminStaff,
    queryFn: ({ signal }) => fetchCurrentPlatformStaff(signal),
    staleTime: 60_000,
    retry: retryOnServerError,
  });
  const { refetch } = query;

  const lastPathname = useRef(pathname);
  useEffect(() => {
    if (lastPathname.current === pathname) return;
    lastPathname.current = pathname;
    void refetch();
  }, [pathname, refetch]);

  // Keep showing the area during a background re-check; only a definite answer changes access.
  if (query.data && !query.isError) return { status: "granted", staff: query.data };
  if (query.isPending) return { status: "loading" };

  const { error } = query;
  // The gateway answers ERR_UNAUTHORIZED when no session cookie is sent.
  const isSignedOut =
    isApiError(error) &&
    (error.code === API_ERROR_CODES.unauthenticated || error.code === API_ERROR_CODES.unauthorized);
  if (isSignedOut) {
    return { status: "signedOut" };
  }
  if (getSessionEndReason(error)) return { status: "sessionEnded" };
  if (isApiError(error) && error.code === API_ERROR_CODES.platformStaffRequired) {
    return { status: "forbidden" };
  }
  return { status: "error", error, retry: () => void refetch() };
}
