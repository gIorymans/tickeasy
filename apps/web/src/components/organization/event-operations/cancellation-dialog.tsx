"use client";

import { Button } from "@/components/ui/button";
import { useOrgCancellation } from "@/hooks/use-org-event-operations";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { useResendCountdown } from "@/hooks/use-resend-countdown";
import type { OrgEvent } from "@/types/organization";
import { CREATOR_INPUT } from "../event-creator/creator-fields";
import { ConfirmDestructiveDialog } from "../ui/confirm-destructive-dialog";
import { OtpInput } from "../ui/otp-input";
import { SkeletonBlock } from "../ui/skeleton-block";
import { operationErrorMessage, useOperationsCopy } from "./operations-copy";

/** Cancellation is gated by an impact quote, a required buyer announcement and a scoped OTP. */
export function CancellationDialog({ event, sessionId, sessionLabel, onClose }: { event: OrgEvent; sessionId: string | null; sessionLabel: string; onClose: () => void }) {
  const t = useOperationsCopy();
  const f = useOrgFormatters();
  const template = `${t.templateStart} ${sessionId ? `${t.templateSession} ${sessionLabel} ·` : t.templateEvent} “${event.name}”. ${t.templateEnd}`;
  const state = useOrgCancellation(event.id, sessionId, template, onClose);
  const { impact, send, cancel } = state;
  const quote = impact.data?.data;
  const invalidMessage = state.touched && !state.announcement.trim();
  const challenge = send.data?.data;
  const error = operationErrorMessage(cancel.error ?? send.error, t);
  return <ConfirmDestructiveDialog
    isOpen onOpenChange={(open) => { if (!open) onClose(); }}
    title={sessionId ? `${t.cancelSessionTitle} ${sessionLabel}?` : t.cancelEventTitle}
    confirmLabel={sessionId ? t.cancelSessionConfirm : t.cancelEventConfirm}
    pendingLabel={t.cancelling} keepLabel={sessionId ? t.keepSession : t.keepEvent}
    onConfirm={state.confirm} isPending={state.pending}
    isConfirmDisabled={!quote || impact.isError || !challenge || state.code.length !== 6 || !state.announcement.trim()}
    errorMessage={error}
  >
    <p className="text-body-sm text-ink-muted">{event.name}</p>
    <p className="text-body-sm">{sessionId ? t.sessionScope : t.eventScope}</p>
    {impact.isPending && <div role="status" className="flex flex-col gap-sm"><p className="text-body-sm">{t.impactLoading}</p><SkeletonBlock className="h-4xl" /></div>}
    {impact.isError && <div className="flex flex-col items-start gap-sm"><p role="alert" className="text-body-sm text-danger">{t.impactError}</p><Button variant="secondary" size="compact" disabled={impact.isFetching} onClick={() => void impact.refetch()}>{t.retry}</Button></div>}
    {quote && !impact.isError && <section aria-label={t.affected} className="flex flex-col gap-lg rounded-sm bg-danger-surface p-lg">
      <dl className="flex flex-col gap-md text-body-sm">{[
        [t.affected, f.formatCount(quote.affected_tickets)],
        [t.refund, f.formatMoney(quote.refund_amount)],
        [t.fees, f.formatMoney(quote.estimated_gateway_fee_amount)],
      ].map(([label, value]) => <div key={label} className="flex flex-wrap items-baseline justify-between gap-sm"><dt>{label}</dt><dd className="text-price-md tabular-nums">{value}</dd></div>)}</dl>
      <p className="text-body-sm">{t.refundHint}</p><p className="text-body-sm">{t.feeHint}</p><p className="text-label-md">{t.irreversible}</p>
    </section>}
    {quote?.changes_settlement_date && <p className="bg-warning-surface p-lg text-body-sm">{quote.settlement_ends_at ? <>{t.settlement} <strong>{f.formatTableDateTime(quote.settlement_ends_at)}</strong> · {t.timezone}</> : t.noSettlement}</p>}
    <div className="flex flex-col gap-sm">
      <label htmlFor="cancellation-announcement" className="text-label-md">{t.announcement}</label>
      <textarea id="cancellation-announcement" required maxLength={2000} rows={5} value={state.announcement} onChange={(input) => state.changeAnnouncement(input.target.value)} onBlur={() => state.setTouched(true)} disabled={state.pending} aria-invalid={invalidMessage} aria-describedby={`cancellation-message-helper${invalidMessage ? " cancellation-message-error" : ""}`} className={`${CREATOR_INPUT} min-w-0 resize-y`} />
      <p id="cancellation-message-helper" className="text-body-sm text-ink-subtle">{t.required} {t.announcementChanged}</p>
      {invalidMessage && <p id="cancellation-message-error" className="text-body-sm text-danger">{t.announcementError}</p>}
    </div>
    {challenge ? <div className="flex min-w-0 flex-col gap-md">
      <OtpInput label={t.otp} description={`${t.sentTo} ${challenge.masked_destination}`} value={state.code} onChange={(code) => { state.setCode(code); cancel.reset(); }} isDisabled={state.pending} />
      <CancellationResend key={challenge.id} seconds={challenge.resend_after_seconds} pending={state.pending} onResend={state.sendCode} />
    </div> : <Button variant="secondary" size="compact" className="self-start whitespace-normal" disabled={state.pending || !quote || impact.isError || !state.announcement.trim()} onClick={() => void state.sendCode()}>{send.isPending ? t.sending : t.sendCode}</Button>}
    <p className="text-body-sm text-ink-subtle">{t.otpHint}</p>
  </ConfirmDestructiveDialog>;
}

function CancellationResend({ seconds, pending, onResend }: { seconds: number; pending: boolean; onResend: () => Promise<boolean> }) {
  const t = useOperationsCopy();
  const countdown = useResendCountdown(seconds);
  if (countdown.secondsLeft > 0) return <p className="text-body-sm text-ink-subtle tabular-nums">{t.resendIn} {countdown.secondsLeft} {t.seconds}</p>;
  return <Button variant="tertiary" size="compact" className="self-start px-0" disabled={pending} onClick={() => void onResend().then((sent) => { if (sent) countdown.restart(); })}>{pending ? t.sending : t.resend}</Button>;
}
