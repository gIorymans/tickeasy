"use client";

import { useLocale } from "next-intl";
import { useEffect } from "react";
import { useDraftSessions } from "@/hooks/use-draft-sessions";
import { Button } from "@/components/ui/button";
import { getSessionIssues, groupDraftSessions, overlappingSessionIds, type DraftSession } from "@/lib/organization/event-sessions";
import { ConfirmDestructiveDialog } from "../ui/confirm-destructive-dialog";
import { SessionTimeFields } from "./session-time-fields";
import { useSessionsCopy } from "./sessions-copy";

/** A schedule ledger with inline editing; overlaps advise rather than prohibit concurrent sessions. */
export function SessionsEditor({ sessions, focusField }: { sessions: DraftSession[]; focusField?: string }) {
  const t = useSessionsCopy();
  const locale = useLocale();
  const editor = useDraftSessions();
  const setExpandedId = editor.setExpandedId;
  useEffect(() => {
    const session = sessions.find((item) => focusField?.startsWith(`session-${item.id}-`));
    if (session) setExpandedId(session.id);
  }, [focusField, sessions, setExpandedId]);
  const overlaps = overlappingSessionIds(sessions);
  const groups = groupDraftSessions(sessions, locale);
  const format = (value: string) => new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { timeZone: "Asia/Ho_Chi_Minh", weekday: "short", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(value));
  const invalidSessions = sessions.map((session, index) => ({ session, index, issues: getSessionIssues(session) })).filter((item) => item.issues.length > 0);
  const focusSessionField = (id: string, field: string) => {
    editor.setExpandedId(id);
    requestAnimationFrame(() => document.getElementById(`session-${id}-${field}`)?.focus());
  };
  return <section aria-labelledby="sessions-editor-title" className="flex min-w-0 flex-col gap-xl">
    <header className="flex flex-col gap-sm"><div className="flex flex-wrap items-baseline justify-between gap-md"><h2 id="sessions-editor-title" className="text-headline-sm">{t.title}</h2><p className="text-body-sm text-ink-subtle" aria-live="polite">{sessions.length} {t.count}</p></div><p className="text-body-sm text-ink-muted">{t.intro}</p><p className="text-body-sm text-ink-subtle">{t.suggestion}</p></header>
    {sessions.length === 0 && <p className="border-y border-border py-xl text-body-md text-ink-muted">{t.empty}</p>}
    {groups.map((group) => <div key={group.key} className="flex min-w-0 flex-col gap-lg">
      {sessions.length > 6 && <h3 className="text-label-lg">{group.label ?? t.undated}</h3>}
      <ol className="divide-y divide-border">{group.items.map(({ session, index }) => {
        const expanded = editor.expandedId === session.id;
        const issues = getSessionIssues(session);
        return <li key={session.id} className="flex min-w-0 flex-col gap-lg py-lg first:pt-0">
          <div className="flex flex-wrap items-start justify-between gap-md">
            <div className="flex min-w-0 flex-col gap-xs"><h3 className="text-label-lg">{t.session} {index + 1}</h3><p className="text-body-sm tabular-nums">{session.startsAt ? format(session.startsAt) : t.undated}</p>{session.endsAt && <p className="text-body-sm text-ink-muted">{t.endsAt}: {format(session.endsAt)}</p>}{!expanded && session.checkinOpensAt && session.checkinClosesAt && <p className="text-body-sm text-ink-subtle">{t.checkin}: {format(session.checkinOpensAt)} – {format(session.checkinClosesAt)}</p>}{!expanded && issues.length > 0 && <p className="text-body-sm text-danger">{t.incomplete}</p>}</div>
            <div className="flex flex-wrap gap-sm"><Button size="compact" variant="tertiary" aria-expanded={expanded} aria-controls={`session-panel-${session.id}`} aria-label={`${expanded ? t.collapse : t.edit} ${index + 1}`} onClick={() => editor.setExpandedId(expanded ? null : session.id)}>{expanded ? t.collapse : t.edit}</Button><Button size="compact" variant="tertiary" aria-label={`${t.duplicate} ${t.session.toLocaleLowerCase(locale)} ${index + 1}`} onClick={() => editor.duplicate(index)}>{t.duplicate}</Button></div>
          </div>
          {overlaps.has(session.id) && <p className="bg-warning-surface p-lg text-body-sm text-warning">{t.overlap}</p>}
          <div id={`session-panel-${session.id}`} hidden={!expanded}>
            {expanded && <div className="flex min-w-0 flex-col gap-lg"><SessionTimeFields session={session} issues={issues} onChange={(field, value) => editor.change(index, field, value)} /><div className="border-t border-border pt-sm"><Button size="compact" variant="tertiary" className="text-danger" aria-label={`${t.remove} ${index + 1}`} onClick={() => editor.setDeleteId(session.id)}>{t.remove}</Button></div></div>}
          </div>
        </li>;
      })}</ol>
    </div>)}
    <Button id="draft-sessions" variant="secondary" size="compact" className="self-start" onClick={editor.add}>{t.add}</Button>
    {overlaps.size > 0 && <p className="text-body-sm text-warning">{t.overlapSummary}</p>}
    {(sessions.length === 0 || invalidSessions.length > 0) && <section aria-labelledby="session-issues-title" className="border-t border-border pt-xl"><h3 id="session-issues-title" className="text-label-md">{t.errors}</h3><ul id="session-issues" className="mt-sm list-disc pl-xl text-body-sm text-danger">{sessions.length === 0 && <li>{t.missing}</li>}{invalidSessions.flatMap(({ session, index, issues }) => issues.map((issue) => <li key={`${session.id}-${issue.field}-${issue.key}`}><button type="button" className="min-h-tap-min text-left underline underline-offset-4" onClick={() => focusSessionField(session.id, issue.field)}>{t.session} {index + 1} · {t[issue.field]}: {t[issue.key]}</button></li>))}</ul></section>}
    <ConfirmDestructiveDialog isOpen={editor.deleteId !== null} onOpenChange={(open) => { if (!open) editor.setDeleteId(null); }} title={t.deleteTitle} confirmLabel={t.remove} pendingLabel={t.deleting} keepLabel={t.keep} onConfirm={editor.confirmDelete}><p className="text-body-md text-ink-muted">{t.deleteHint}</p></ConfirmDestructiveDialog>
  </section>;
}
