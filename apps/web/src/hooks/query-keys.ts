/** React Query keys shared by hooks that read or invalidate the same data. */
export const QUERY_KEYS = {
  session: ["session"] as const,
  unreadNotificationCount: ["notifications", "unread-count"] as const,
  upcomingEvents: (locale: string, cityCode: string | null) =>
    ["events", "upcoming", locale, cityCode ?? "all"] as const,
};
