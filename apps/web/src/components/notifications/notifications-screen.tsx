"use client";

import { useLocale } from "next-intl";
import { Container } from "@/components/layout/container";
import type { AppLocale } from "@/i18n/routing";
import { NotificationInbox } from "./notification-inbox";
import { notificationCopy } from "./notification-copy";

/** Full inbox reached from the phone bell, with the same contents available on desktop. */
export function NotificationsScreen() {
  const copy = notificationCopy(useLocale() as AppLocale);
  return <Container className="py-xl md:py-2xl">
    <div className="max-w-reading-max">
      <h1 className="text-headline-lg text-ink">{copy.title}</h1>
      <p className="mt-sm text-body-sm text-ink-subtle">{copy.intro}</p>
      <section aria-label={copy.title} className="mt-xl bg-surface"><NotificationInbox /></section>
    </div>
  </Container>;
}
