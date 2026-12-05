"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { Button } from "@/components/ui/button";
import { useOrgCancellation } from "@/hooks/use-org-event-operations";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import type { RefundImpactView } from "@/types/refund-requests";
import type { OrgEvent } from "@/types/organization";
import { CREATOR_INPUT } from "../event-creator/creator-fields";
import { ConfirmDestructiveDialog } from "../ui/confirm-destructive-dialog";
import { SkeletonBlock } from "../ui/skeleton-block";
import { operationErrorMessage, useOperationsCopy } from "./operations-copy";

const REASON_MAX = 1000;
const ANNOUNCEMENT_MAX = 5000;

/**
 * Cancelling a session or the event sends a refund request to Tickeasy: the dialog shows the
 * authoritative impact, asks the reason for the admin and the announcement for buyers.
 */
export function CancellationDialog({ event, sessionId, sessionLabel, onClose }: { event: OrgEvent; sessionId: string | null; sessionLabel: string; onClose: () => void }) {
  const t = useOperationsCopy();
  const apiMessage = useApiErrorMessage();
  const template = `${t.templateStart} ${sessionId ? `${t.templateSession} ${sessionLabel} ·` : t.templateEvent} “${event.name}”. ${t.templateEnd}`;
  const state = useOrgCancellation(event.id, sessionId, template, onClose);
  const { impact, quote, submit } = state;
  const reasonMissing = state.touched && !state.reason.trim();
  const announcementMissing = state.touched && !state.announcement.trim();
  return <ConfirmDestructiveDialog
    isOpen onOpenChange={(open) => { if (!open) onClose(); }}
    title={sessionId ? `${t.cancelSessionTitle} ${sessionLabel}?` : t.cancelEventTitle}
    confirmLabel={sessionId ? t.cancelSessionConfirm : t.cancelEventConfirm}
    pendingLabel={t.cancelling} keepLabel={sessionId ? t.keepSession : t.keepEvent}
    onConfirm={state.confirm} isPending={submit.isPending}
    isConfirmDisabled={state.blocked}
    errorMessage={operationErrorMessage(submit.error, t, apiMessage(submit.error))}
  >
    <p className="text-body-sm text-ink-muted">{event.name}</p>
    <p className="text-body-sm">{sessionId ? t.sessionScope : t.eventScope}</p>
    {impact.isPending && <div role="status" className="flex flex-col gap-sm"><p className="text-body-sm">{t.impactLoading}</p><SkeletonBlock className="h-4xl" /></div>}
    {impact.isError && <div className="flex flex-col items-start gap-sm"><p role="alert" className="text-body-sm text-danger">{apiMessage(impact.error) ?? t.impactError}</p><Button variant="secondary" size="compact" disabled={impact.isFetching} onClick={() => void impact.refetch()}>{t.retry}</Button></div>}
    {quote && !impact.isError && <ImpactSummary quote={quote} />}
    <p className="bg-warning-surface p-lg text-body-sm">{t.reviewHint}</p>
    <TextField id="cancellation-reason" label={t.reason} helper={t.reasonHelper} error={reasonMissing ? t.reasonError : null} value={state.reason} maxLength={REASON_MAX} rows={3} disabled={submit.isPending} onChange={state.changeReason} onBlur={() => state.setTouched(true)} />
    <TextField id="cancellation-announcement" label={t.announcement} helper={t.required} error={announcementMissing ? t.announcementError : null} value={state.announcement} maxLength={ANNOUNCEMENT_MAX} rows={5} disabled={submit.isPending} onChange={state.changeAnnouncement} onBlur={() => state.setTouched(true)} />
  </ConfirmDestructiveDialog>;
}

function ImpactSummary({ quote }: { quote: RefundImpactView }) {
  const t = useOperationsCopy();
  const f = useOrgFormatters();
  const rows: [string, string][] = [
    [t.affected, f.formatCount(quote.affectedTickets)],
    [t.refund, f.formatMoney(quote.refundAmount)],
    ...(quote.alreadyRefundedAmount > 0 ? [[t.alreadyRefunded, f.formatMoney(quote.alreadyRefundedAmount)] as [string, string]] : []),
    [t.fees, f.formatMoney(quote.estimatedDebtAmount)],
    [t.waivedFee, f.formatMoney(quote.waivedPlatformFeeAmount)],
  ];
  return <>
    {quote.claimedByRefundRequestId && <p role="alert" className="bg-danger-surface p-lg text-body-sm">{t.claimed}</p>}
    {quote.refundAllowed === false && <p role="alert" className="bg-danger-surface p-lg text-body-sm">{t.paidOut}</p>}
    {quote.refundAllowed === null && <p className="bg-warning-surface p-lg text-body-sm">{t.settlementUnknown}</p>}
    <section aria-label={t.affected} className="flex flex-col gap-lg rounded-sm bg-danger-surface p-lg">
      <dl className="flex flex-col gap-md text-body-sm">{rows.map(([label, value]) => <div key={label} className="flex flex-wrap items-baseline justify-between gap-sm"><dt>{label}</dt><dd className="text-price-md tabular-nums">{value}</dd></div>)}</dl>
      <p className="text-body-sm">{t.refundHint}</p><p className="text-body-sm">{t.feeHint}</p><p className="text-label-md">{t.irreversible}</p>
    </section>
    {quote.changesSettlementDate && <p className="bg-warning-surface p-lg text-body-sm">{quote.settlementEndsAt ? <>{t.settlement} <strong>{f.formatTableDateTime(quote.settlementEndsAt)}</strong> · {t.timezone}</> : t.noSettlement}</p>}
  </>;
}

interface TextFieldProps { id: string; label: string; helper: string; error: string | null; value: string; maxLength: number; rows: number; disabled: boolean; onChange: (value: string) => void; onBlur: () => void }

function TextField({ id, label, helper, error, value, maxLength, rows, disabled, onChange, onBlur }: TextFieldProps) {
  return <div className="flex flex-col gap-sm">
    <label htmlFor={id} className="text-label-md">{label}</label>
    <textarea id={id} required maxLength={maxLength} rows={rows} value={value} onChange={(input) => onChange(input.target.value)} onBlur={onBlur} disabled={disabled} aria-invalid={Boolean(error)} aria-describedby={`${id}-helper${error ? ` ${id}-error` : ""}`} className={`${CREATOR_INPUT} min-w-0 resize-y`} />
    <p id={`${id}-helper`} className="text-body-sm text-ink-subtle">{helper}</p>
    {error && <p id={`${id}-error`} className="text-body-sm text-danger">{error}</p>}
  </div>;
}
