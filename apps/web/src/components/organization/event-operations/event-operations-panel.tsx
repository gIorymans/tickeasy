"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useClaimedSessions } from "@/hooks/use-org-event-operations";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { useProfileEvent } from "../event-profile/event-profile-context";
import { useOrgWorkspace } from "../org-workspace-context";
import { StatusTag } from "../ui/status-tag";
import { CancellationDialog } from "./cancellation-dialog";
import { useOperationsCopy } from "./operations-copy";

/** Manager-only destructive entry points are kept apart from the performance editing form. */
export function EventOperationsPanel() {
  const event = useProfileEvent();
  const { can } = useOrgWorkspace();
  const t = useOperationsCopy();
  const f = useOrgFormatters();
  const [target, setTarget] = useState<{ sessionId: string | null; label: string } | null>(null);
  const visible = can("cancelEvents") && !["DRAFT", "REJECTED", "PENDING_APPROVAL"].includes(event.state);
  const { claimed } = useClaimedSessions(event.id, visible);
  if (!visible) return null;
  const editable = ["APPROVED", "ON_SALE", "SALE_PAUSED"].includes(event.state);
  const active = event.sessions.filter((session) => session.status === "SCHEDULED");
  const eventBlocked = !editable || !active.length || claimed.size > 0;
  const blockedReason = !active.length ? t.noSessions : !editable ? t.unavailable : t.eventClaimed;
  const label = (startsAt: string) => `${f.formatTime(startsAt)}, ${f.describeDate(startsAt).longDate}`;
  return <section aria-labelledby="event-operations-title" className="mt-2xl max-w-reading-max border-t border-border-strong pt-xl">
    <h2 id="event-operations-title" className="mb-lg text-headline-sm">{t.other}</h2>
    <div className="divide-y divide-border bg-surface">
      {event.sessions.map((session) => <div key={session.id} className="flex flex-col items-start justify-between gap-sm p-lg sm:flex-row sm:items-center">
        <time dateTime={session.startsAt} className="text-body-sm tabular-nums">{label(session.startsAt)}</time>
        {session.status === "CANCELLED" ? <StatusTag tone="negative">{t.cancelled}</StatusTag>
          : session.status === "COMPLETED" ? <StatusTag tone="neutral">{t.completed}</StatusTag>
          : claimed.has(session.id) ? <StatusTag tone="waiting">{t.pendingRefund}</StatusTag>
          : <Button variant="secondary" size="compact" className="border-danger text-danger" disabled={!editable} onClick={() => setTarget({ sessionId: session.id, label: label(session.startsAt) })}>{t.cancelSession}</Button>}
      </div>)}
      <div className="flex flex-col items-start gap-sm p-lg"><p className="text-body-sm text-ink-muted">{t.eventScope}</p><Button variant="secondary" size="compact" className="border-danger text-danger" disabled={eventBlocked} aria-describedby={eventBlocked ? "cancel-event-blocked" : undefined} onClick={() => setTarget({ sessionId: null, label: t.allSessions })}>{t.cancelEvent}</Button>{eventBlocked && <p id="cancel-event-blocked" className="text-body-sm text-ink-subtle">{blockedReason}</p>}</div>
    </div>
    {target && <CancellationDialog key={target.sessionId ?? "event"} event={event} sessionId={target.sessionId} sessionLabel={target.label} onClose={() => setTarget(null)} />}
  </section>;
}
