import { useTranslations } from "next-intl";
import { Suspense, type ReactNode } from "react";
import { resolvePageLocale } from "@/i18n/page-locale";
import {
  EventProfile,
  EventProfileSkeleton,
} from "@/components/organization/event-profile/event-profile";

// The event is read in the browser and the tabs render only once it has loaded and the role may
// see it, so the server render has no tab content to validate for instant navigation. Switching
// tabs keeps this layout mounted and only swaps the tab page.
export const instant = false;

type EventProfileParams = LayoutProps<"/[locale]/org/events/[eventId]">["params"];

/** Event profile frame (header, status notices, tab row) shared by every tab of one event. */
export default async function EventProfileLayout({
  children,
  params,
}: LayoutProps<"/[locale]/org/events/[eventId]">) {
  await resolvePageLocale();
  return (
    <Suspense fallback={<EventProfileFallback />}>
      <EventProfileForParams params={params}>{children}</EventProfileForParams>
    </Suspense>
  );
}

async function EventProfileForParams({
  params,
  children,
}: {
  params: EventProfileParams;
  children: ReactNode;
}) {
  const { eventId } = await params;
  return <EventProfile eventId={eventId}>{children}</EventProfile>;
}

function EventProfileFallback() {
  const t = useTranslations("EventProfile");
  return <EventProfileSkeleton label={t("loading")} />;
}
