"use client";
import type { FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { useBroadcastComposer } from "@/hooks/use-broadcast-composer";
import { smsMetrics } from "@/lib/organization/broadcast";
import type { BroadcastValues, OrgBroadcastData } from "@/types/org-broadcast";
import type { OrgEvent } from "@/types/organization";
import { BroadcastPreview } from "./broadcast-preview";
import { BroadcastConfirmDialog } from "./broadcast-confirm-dialog";
import { useBroadcastCopy } from "./broadcast-copy";

const INPUT = "min-h-tap-min w-full rounded-sm border border-border-strong bg-surface px-md py-sm text-body-md text-ink disabled:bg-neutral";
const RADIO = "size-5 accent-ink";

/** Two-column drafting workspace with safe plain-text preview and an explicit send confirmation. */
export function BroadcastComposer({ event, recipients, pending, error, onSubmit, resetError, onBack }: { event: OrgEvent; recipients: OrgBroadcastData["recipients"]; pending: boolean; error: string | null; onSubmit: (values: BroadcastValues) => void; resetError: () => void; onBack: () => void }) {
  const t = useBroadcastCopy();
  const f = useOrgFormatters();
  const state = useBroadcastComposer(event.sessions.map((session) => session.id));
  const { values, issues, attempted } = state;
  const count = recipients.find((row) => row.session_id === values.session_id && row.channel === values.channel)?.count ?? 0;
  const selectedSession = event.sessions.find((session) => session.id === values.session_id);
  const scope = selectedSession ? f.formatTableDateTime(selectedSession.startsAt) : t.all;
  const sms = smsMetrics(values.content);
  function review(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    resetError();
    if (state.validate() && count > 0) state.setConfirmOpen(true);
  }
  return <div className="flex min-w-0 flex-col gap-xl">
    <div><Button variant="tertiary" size="compact" onClick={onBack} disabled={pending}>{t.back}</Button></div>
    <div className="grid min-w-0 items-start gap-xl lg:grid-cols-12">
      <form noValidate onSubmit={review} className="flex min-w-0 max-w-reading-max flex-col gap-xl bg-surface p-lg lg:col-span-8 md:p-xl" aria-labelledby="broadcast-compose-title">
        <h3 id="broadcast-compose-title" className="text-headline-sm">{t.compose}</h3>
        <fieldset disabled={pending} className="flex min-w-0 flex-col gap-xl">
          <div className="flex flex-col gap-sm">
            <label htmlFor="broadcast-scope" className="text-label-md">{t.scope}</label>
            <select id="broadcast-scope" className={INPUT} value={values.session_id ?? ""} onChange={(event) => state.update("session_id", event.target.value || null)} aria-invalid={attempted && issues.scope || undefined} aria-describedby={attempted && issues.scope ? "broadcast-scope-error" : undefined}>
              <option value="">{t.all}</option>{event.sessions.map((session) => <option key={session.id} value={session.id}>{f.formatTableDateTime(session.startsAt)}</option>)}
            </select>
            {attempted && issues.scope && <p id="broadcast-scope-error" className="text-body-sm text-danger">{t.invalidScope}</p>}
          </div>
          <fieldset className="flex flex-col gap-sm"><legend className="mb-sm text-label-md">{t.channel}</legend><div className="flex flex-wrap gap-xl">{(["EMAIL", "SMS"] as const).map((channel) => <label key={channel} className="flex min-h-tap-min items-center gap-sm text-body-md"><input className={RADIO} type="radio" name="broadcast-channel" value={channel} checked={values.channel === channel} onChange={() => state.update("channel", channel)} />{channel === "EMAIL" ? "Email" : "SMS"}</label>)}</div></fieldset>
          <div className="flex flex-col gap-sm">
            <label htmlFor="broadcast-title" className="text-label-md">{t.subject}</label>
            <input id="broadcast-title" value={values.title} onChange={(event) => state.update("title", event.target.value)} className={INPUT} maxLength={255} aria-invalid={attempted && issues.title || undefined} aria-describedby={`broadcast-title-hint${attempted && issues.title ? " broadcast-title-error" : ""}`} />
            <p id="broadcast-title-hint" className="text-body-sm text-ink-subtle">{values.channel === "EMAIL" ? t.titleHint : t.smsTitleHint}</p>
            {attempted && issues.title && <p id="broadcast-title-error" className="text-body-sm text-danger">{t.requiredTitle}</p>}
          </div>
          <div className="flex min-w-0 flex-col gap-sm">
            <label htmlFor="broadcast-content" className="text-label-md">{t.content}</label>
            <textarea id="broadcast-content" value={values.content} onChange={(event) => state.update("content", event.target.value)} className={`${INPUT} resize-y`} rows={7} aria-invalid={attempted && issues.content || undefined} aria-describedby={attempted && issues.content ? "broadcast-content-error" : undefined} />
            {attempted && issues.content && <p id="broadcast-content-error" className="text-body-sm text-danger">{t.requiredContent}</p>}
            {values.channel === "SMS" && <div className="flex flex-col gap-xs text-body-sm text-ink-subtle"><p className="tabular-nums" aria-live="polite">{f.formatCount(sms.characters)} {t.characters} · {f.formatCount(sms.segments)} {t.segments}</p><p>{sms.unicode ? t.unicode : t.gsm}</p></div>}
          </div>
          <fieldset className="flex flex-col gap-sm"><legend className="mb-sm text-label-md">{t.time}</legend><div className="flex flex-wrap gap-xl">{[false, true].map((scheduled) => <label key={String(scheduled)} className="flex min-h-tap-min items-center gap-sm text-body-md"><input type="radio" className={RADIO} name="broadcast-timing" checked={state.scheduled === scheduled} onChange={() => state.chooseTiming(scheduled)} />{scheduled ? t.scheduled : t.now}</label>)}</div></fieldset>
          {state.scheduled && <div className="flex flex-col gap-sm"><label htmlFor="broadcast-time" className="text-label-md">{t.scheduleLabel}</label><input id="broadcast-time" type="datetime-local" className={`${INPUT} min-w-0`} value={state.localTime} onChange={(event) => state.changeTime(event.target.value)} aria-invalid={attempted && issues.schedule || undefined} aria-describedby={`broadcast-time-hint${attempted && issues.schedule ? " broadcast-time-error" : ""}`} /><p id="broadcast-time-hint" className="text-body-sm text-ink-subtle">{t.timezone}</p>{attempted && issues.schedule && <p id="broadcast-time-error" className="text-body-sm text-danger">{t.invalidSchedule}</p>}</div>}
        </fieldset>
        {attempted && Object.values(issues).some(Boolean) && <p role="alert" className="text-body-sm text-danger">{t.invalid}</p>}
        {!count && <p className="text-body-sm text-ink-muted">{t.noRecipients}</p>}
        <div className="flex justify-start border-t border-border pt-lg"><Button type="submit" size="compact" variant={state.confirmOpen ? "secondary" : "primary"} disabled={pending || !count}>{t.send}</Button></div>
      </form>
      <div className="min-w-0 lg:col-span-4"><BroadcastPreview values={values} count={count} scope={scope} eventName={event.name} /></div>
    </div>
    <BroadcastConfirmDialog open={state.confirmOpen} setOpen={state.setConfirmOpen} values={values} count={count} scope={scope} pending={pending} error={error} onConfirm={() => { if (state.validate()) onSubmit(values); else state.setConfirmOpen(false); }} />
  </div>;
}
