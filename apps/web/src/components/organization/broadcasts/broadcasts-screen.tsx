"use client";
import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useOrgBroadcasts } from "@/hooks/use-org-broadcasts";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import type { OrgBroadcastDto } from "@/types/org-broadcast";
import { useProfileEvent } from "../event-profile/event-profile-context";
import { ConfirmDestructiveDialog } from "../ui/confirm-destructive-dialog";
import { SkeletonBlock } from "../ui/skeleton-block";
import { BroadcastHistory } from "./broadcast-history";
import { BroadcastComposer } from "./broadcast-composer";
import { useBroadcastCopy } from "./broadcast-copy";

/** Event announcements: history, scheduling, cancellation and a separately confirmed composer. */
export function BroadcastsScreen() {
  const event = useProfileEvent();
  const t = useBroadcastCopy();
  const f = useOrgFormatters();
  const apiMessage = useApiErrorMessage();
  const { query, send, cancel } = useOrgBroadcasts(event.id);
  const [composing, setComposing] = useState(false);
  const [cancelling, setCancelling] = useState<OrgBroadcastDto | null>(null);
  const [notice, setNotice] = useState<"sent" | "scheduledSuccess" | "cancelled" | null>(null);
  function compose() { setNotice(null); send.reset(); setComposing(true); }
  return <section className="flex min-w-0 flex-col gap-xl" aria-labelledby="broadcast-title-heading">
    <header className="flex flex-wrap items-start justify-between gap-lg">
      <div className="flex flex-col gap-sm"><h2 id="broadcast-title-heading" className="text-headline-md">{t.title}</h2><p className="text-body-sm text-ink-muted">{t.intro}</p></div>
      {!composing && Boolean(query.data?.data.campaigns.length) && <Button variant={cancelling ? "secondary" : "primary"} size="compact" onClick={compose}>{t.compose}</Button>}
    </header>
    {notice && <p role="status" className="bg-success-surface p-lg text-body-sm text-success">{t[notice]}</p>}
    {query.isError && query.data && <div className="flex flex-wrap items-center gap-lg bg-danger-surface p-lg"><p role="alert" className="text-body-sm text-danger">{t.loadError}</p><Button variant="secondary" size="compact" disabled={query.isFetching} onClick={() => void query.refetch()}>{t.retry}</Button></div>}
    {query.isPending ? <div role="status" aria-label={t.loading} className="flex flex-col gap-lg bg-surface p-lg"><span className="sr-only">{t.loading}</span><SkeletonBlock className="h-tap-min w-full" /><SkeletonBlock className="h-table-row w-full" /><SkeletonBlock className="h-table-row w-full" /></div>
      : !query.data ? <div className="flex flex-col items-start gap-lg bg-surface p-lg"><p role="alert" className="text-body-sm text-danger">{t.loadError}</p><Button variant="secondary" size="compact" disabled={query.isFetching} onClick={() => void query.refetch()}>{t.retry}</Button></div>
      : composing ? <BroadcastComposer event={event} recipients={query.data.data.recipients} pending={send.isPending} error={send.isError ? (apiMessage(send.error) ?? t.sendError) : null} resetError={send.reset} onBack={() => { setComposing(false); send.reset(); }} onSubmit={(values) => send.mutate(values, { onSuccess: () => { setComposing(false); setNotice(values.scheduled_at ? "scheduledSuccess" : "sent"); } })} />
      : query.data.data.campaigns.length ? <BroadcastHistory event={event} campaigns={query.data.data.campaigns} onCancel={(campaign) => { cancel.reset(); setCancelling(campaign); }} />
      : <div className="flex flex-col items-start gap-lg bg-surface p-lg md:p-xl"><p className="text-body-sm">{t.empty}</p><Button size="compact" onClick={compose}>{t.compose}</Button></div>}
    <ConfirmDestructiveDialog isOpen={cancelling !== null} onOpenChange={(open) => { if (!open) setCancelling(null); }} title={t.cancelTitle} confirmLabel={t.cancel} pendingLabel={t.cancelling} keepLabel={t.keep} isPending={cancel.isPending} errorMessage={cancel.isError ? (apiMessage(cancel.error) ?? t.cancelError) : null} onConfirm={() => { if (cancelling) cancel.mutate(cancelling.id, { onSuccess: () => { setCancelling(null); setNotice("cancelled"); } }); }}>
      <p className="break-words text-label-md">{cancelling?.title}</p><p className="text-body-sm">{t.cancelBody}</p><p className="text-body-sm">{f.formatCount(cancelling?.recipient_count ?? 0)} {t.holders}</p>{cancelling?.scheduled_at && <p className="text-body-sm">{f.formatTableDateTime(cancelling.scheduled_at)} · {t.timezone}</p>}
    </ConfirmDestructiveDialog>
  </section>;
}
