"use client";

import { useQuery } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { fetchEventDetail } from "@/services/event-detail-service";
import type { WaitingRoomEvent } from "@/types/waiting-room";
import { QUERY_KEYS } from "./query-keys";

/**
 * Event and session shown above the queue. The gateway's waiting room entry carries no event data,
 * so the page reads the public event named in its URL. The header is optional: without a slug,
 * or when the event cannot be read, the queue still works and the header is left out.
 * @param slug `events.slug` from the `event` query parameter, or null when absent
 * @param sessionId `event_sessions` id from the URL
 * @returns the event, or null while loading or when it is unavailable
 */
export function useWaitingRoomEvent(slug: string | null, sessionId: string): WaitingRoomEvent | null {
  const locale = useLocale();
  const query = useQuery({
    queryKey: QUERY_KEYS.waitingRoomEvent(slug ?? "", locale),
    queryFn: () => fetchEventDetail({ locale, slug: slug ?? "" }),
    enabled: Boolean(slug),
    // Name and session times do not change while the buyer waits.
    staleTime: Infinity,
    retry: 1,
  });

  const event = query.data;
  if (!event) return null;
  return {
    slug: event.slug,
    name: event.name,
    categoryName: event.categoryName,
    bannerUrl: event.bannerUrl,
    saleStartAt: event.saleStartAt,
    sessionStartsAt: event.sessions.find((session) => session.id === sessionId)?.startsAt ?? null,
  };
}
