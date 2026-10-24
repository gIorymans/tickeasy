"use client";

import { useState } from "react";
import { useLocale } from "next-intl";
import { ButtonLink } from "@/components/ui/button-link";
import { orgEventPath } from "@/config/org-routes";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { overviewRatio } from "@/lib/organization/event-overview";
import type { OverviewSession } from "@/types/org-event-overview";
import { useOverviewCopy } from "./overview-copy";
import { SalesMeter } from "./sales-meter";

const MILESTONES = [
  .25,
  .5,
  .75,
  .9
];

/** Stable live region only changes when a 25/50/75/90 percent threshold is crossed. */
export function OverviewLiveCheckin({ eventId, session }: { eventId: string; session: OverviewSession }) {
  const c = useOverviewCopy();
  const f = useOrgFormatters();
  const locale = useLocale();
  const ratio = overviewRatio(session.checked_in_tickets, session.total_tickets);
  const [initialMark] = useState(() => MILESTONES.filter((mark) => mark <= ratio).at(-1) ?? 0);
  const currentMark = MILESTONES.filter((mark) => mark <= ratio).at(-1) ?? 0;
  const announcement = currentMark > initialMark ? `${c.milestone} ${f.formatRate(currentMark)}.` : "";
  return <section aria-labelledby={`live-heading-${session.id}`} className="bg-surface p-lg md:p-xl">
    <div className="flex flex-wrap items-start justify-between gap-lg">
      <div>
        <h2 id={`live-heading-${session.id}`} className="text-headline-sm">
          {c.live}
        </h2>
        <p className="mt-xs text-body-sm text-ink-muted">
          {c.session}{" "}
          {f.formatTableDateTime(session.starts_at)}
        </p>
      </div>
      <div>
        <ButtonLink href={orgEventPath(eventId, "notifications")} variant="primary" size="compact">
          {c.notify}
        </ButtonLink>
        <p className="mt-sm max-w-inspector-width text-body-sm text-ink-subtle">
          {c.notificationPending}
        </p>
      </div>
    </div>
    <p className="mt-xl text-body-sm text-ink-muted">
      {c.checkedIn}
    </p>
    <p className="mt-sm break-words text-figure-lg tabular-nums">
      {f.formatQuantityOf(session.checked_in_tickets, session.total_tickets, c.tickets)}
    </p>
    <div className="mt-lg">
      <SalesMeter value={session.checked_in_tickets} total={session.total_tickets} label={c.checkinRate} />
    </div>
    <div className="mt-md flex flex-wrap justify-between gap-sm text-body-sm text-ink-subtle tabular-nums">
      <p>
        {f.formatRate(ratio)}
      </p>
      <p>
        {c.refreshed}{" "}
        <time dateTime={session.updated_at}>
          {new Intl.DateTimeFormat(locale === "en" ? "en-GB" : "vi-VN", {
            timeZone: "Asia/Ho_Chi_Minh",
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
            hour12: false
          }).format(new Date(session.updated_at))}
        </time>
      </p>
    </div>
    <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
      {announcement}
    </p>
  </section>;
}
