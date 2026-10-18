import { notFound } from "next/navigation";
import { connection } from "next/server";
import { EVENT_SESSION_PARAM } from "@/config/routes";
import type { AppLocale } from "@/i18n/routing";
import { resolveEventDetailState } from "@/lib/events/event-detail-state";
import { getEventDetail } from "@/services/event-detail-loader";
import { EventDetailScreen } from "./event-detail-screen";
import { EventJsonLd } from "./event-json-ld";

interface EventDetailSectionProps {
  locale: AppLocale;
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Request-time part of the event detail page: loads the event and resolves everything that
 * depends on the current time (sale window, upcoming sessions, early-bird prices).
 * Must render inside a `<Suspense>` boundary.
 */
export async function EventDetailSection({ locale, params, searchParams }: EventDetailSectionProps) {
  // The page depends on the current time, so it is only rendered for a real request.
  await connection();
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const event = await getEventDetail(locale, slug);
  if (!event) notFound();

  const requestedSession = query[EVENT_SESSION_PARAM];
  const state = resolveEventDetailState(
    event,
    typeof requestedSession === "string" ? requestedSession : null,
  );

  return (
    <>
      <EventJsonLd event={event} sessions={state.sessions} offers={state.offers} locale={locale} />
      <EventDetailScreen event={event} {...state} />
    </>
  );
}
