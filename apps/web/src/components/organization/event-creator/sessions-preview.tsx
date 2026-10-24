"use client";

import { useLocale } from "next-intl";
import { groupDraftSessions, type DraftSession } from "@/lib/organization/event-sessions";
import { useSessionsCopy } from "./sessions-copy";

/** Read-only draft schedule: no invented inventory or selectable purchase action. */
export function SessionsPreview({ sessions }: { sessions: DraftSession[] }) {
  const t = useSessionsCopy();
  const locale = useLocale();
  const complete = sessions.filter((session) => session.startsAt && session.endsAt && session.endsAt > session.startsAt);
  if (complete.length === 0) return null;
  const format = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: "Asia/Ho_Chi_Minh", weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return <section aria-label={t.previewTitle} className="flex flex-col gap-lg"><h2 className="text-headline-md">{t.previewTitle}</h2>{groupDraftSessions(complete, locale).map((group) => <div key={group.key} className="flex flex-col gap-sm">{group.label && <h3 className="text-label-lg">{group.label}</h3>}<ul className="divide-y divide-border">{group.items.map(({ session }) => <li key={session.id} className="py-lg text-label-md tabular-nums">{format.format(new Date(session.startsAt!))}</li>)}</ul></div>)}</section>;
}
