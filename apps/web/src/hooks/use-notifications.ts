"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import type { AppLocale } from "@/i18n/routing";
import { fetchNotifications, markNotificationsRead } from "@/services/notification-service";
import { QUERY_KEYS } from "./query-keys";
import { useUnreadNotificationCount } from "./use-unread-notification-count";

const PAGE_SIZE = 5;

/** Shared paginated inbox and read receipts for the notification page and desktop popover. */
export function useNotifications() {
  const locale = useLocale() as AppLocale;
  const client = useQueryClient();
  const count = useUnreadNotificationCount(true);
  const list = useInfiniteQuery({
    queryKey: QUERY_KEYS.notificationList(locale),
    queryFn: ({ pageParam, signal }) => fetchNotifications(pageParam, PAGE_SIZE, locale, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => last.meta.has_next ? last.meta.page + 1 : undefined,
    networkMode: "always", retry: 1,
  });
  const markRead = useMutation({
    mutationFn: markNotificationsRead, networkMode: "always",
    onSuccess: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: QUERY_KEYS.notifications }),
        client.invalidateQueries({ queryKey: QUERY_KEYS.unreadNotificationCount }),
      ]);
    },
  });
  return { list, count, markRead, items: list.data?.pages.flatMap((page) => page.data) ?? [] };
}
