"use client";

import { useQuery } from "@tanstack/react-query";
import { UNREAD_COUNT_REFRESH_MS } from "@/config/api";
import { fetchUnreadNotificationCount } from "@/services/notification-service";
import { QUERY_KEYS } from "./query-keys";

/**
 * Unread in-app notification count for the header bell, refreshed periodically.
 * @param enabled only true for signed-in buyers
 */
export function useUnreadNotificationCount(enabled: boolean) {
  return useQuery({
    queryKey: QUERY_KEYS.unreadNotificationCount,
    queryFn: fetchUnreadNotificationCount,
    enabled,
    refetchInterval: UNREAD_COUNT_REFRESH_MS,
  });
}
