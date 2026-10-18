/** React Query keys shared by hooks that read or invalidate the same data. */
export const QUERY_KEYS = {
  session: ["session"] as const,
  /** Prefix of every organization workspace query, invalidated together on a membership change. */
  org: ["org"] as const,
  orgMembership: ["org", "membership"] as const,
  orgEvent: (eventId: string, locale: string) => ["org", "events", eventId, locale] as const,
  organizerApplication: ["organizer", "application"] as const,
  banks: ["banks"] as const,
  organizerContract: (locale: string) => ["organizer", "contract", locale] as const,
  unreadNotificationCount: ["notifications", "unread-count"] as const,
  upcomingEvents: (locale: string, cityCode: string | null) =>
    ["events", "upcoming", locale, cityCode ?? "all"] as const,
  /** @param filtersKey output of `searchFiltersKey` */
  searchEvents: (locale: string, filtersKey: string) =>
    ["events", "search", locale, filtersKey] as const,
  keywordSuggestions: (locale: string, keyword: string) =>
    ["events", "suggestions", locale, keyword] as const,
};
