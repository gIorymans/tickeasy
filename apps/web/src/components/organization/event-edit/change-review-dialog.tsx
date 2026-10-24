"use client";

import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Button } from "@/components/ui/button";
import { CREATOR_INPUT } from "../event-creator/creator-fields";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import type { EventEditChange } from "@/types/org-event-edit";
import type { DraftRefundPolicy } from "@/lib/organization/event-policy";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { useEditCopy } from "./edit-copy";

/** Approval confirmation keeps focus inside and presents before/after as actual text. */
export function ChangeReviewDialog({ isOpen, onOpenChange, changes, values, reason, onReasonChange, reasonTouched, onReasonBlur, pending, error, affected, hasImmediate, onSubmit }: { isOpen: boolean; onOpenChange: (value: boolean) => void; changes: EventEditChange[]; values: EventDraftValues; reason: string; onReasonChange: (value: string) => void; reasonTouched: boolean; onReasonBlur: () => void; pending: boolean; error: boolean; affected: number; hasImmediate: boolean; onSubmit: () => void }) {
  const t = useEditCopy(); const { formatMoney, formatCount, formatTableDateTime, formatRateBp } = useOrgFormatters();
  const showValue = (change: EventEditChange, side: "before" | "after") => {
    const value = change[side];
    if (value === null) return t.noValue;
    if (change.field === "price") return formatMoney(Number(value));
    if (change.field === "totalQuantity") return formatCount(Number(value));
    if (change.field === "startsAt" || change.field === "endsAt") return formatTableDateTime(String(value));
    if (change.field === "refundPolicy") {
      const policy = JSON.parse(String(value)) as DraftRefundPolicy;
      return policy.type === "NON_REFUNDABLE" ? t.none : policy.tiers.map((tier) => `${(tier.minHoursBeforeSession ?? 0) / 24} ${t.tier}: ${formatRateBp(tier.refundRateBp ?? 0)}`).join("; ");
    }
    if (change.field === "newClass") { const ticket = values.ticketing.ticketClasses.find((item) => item.name.vi === change.label || item.name.en === change.label); return ticket ? `${String(value)} · ${formatMoney(ticket.price ?? 0)} · ${formatCount(ticket.totalQuantity ?? 0)}` : String(value); }
    return String(value);
  };
  const label = (change: EventEditChange) => `${change.field === "newClass" ? t.newClass : t[change.field]}${change.label ? ` · ${change.label === "vi" || change.label === "en" ? t[change.label] : change.field === "startsAt" || change.field === "endsAt" ? `${t.session} ${change.label}` : change.label}` : ""}`;
  const reasonInvalid = reasonTouched && !reason.trim();
  return <ModalOverlay isOpen={isOpen} onOpenChange={(open) => { if (!pending) onOpenChange(open); }} isDismissable={!pending} isKeyboardDismissDisabled={pending} className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-lg"><Modal className="max-h-[calc(100dvh-var(--spacing-2xl))] w-full max-w-reading-max overflow-y-auto rounded-sm bg-surface outline-none"><Dialog className="flex flex-col gap-xl p-lg outline-none sm:p-xl"><Heading slot="title" className="text-headline-md">{t.reviewTitle}</Heading><p className="bg-info-surface p-lg text-body-sm">{t.publicHint}</p>
    <dl className="flex flex-col gap-lg">{changes.map((change, index) => <div key={`${change.field}-${index}`} className="rounded-sm border border-border p-lg text-body-sm"><dt className="mb-md text-label-md">{label(change)}</dt><dd className="flex flex-col gap-sm"><span className="text-ink-subtle">{t.old}: <del className="break-words">{showValue(change, "before")}</del></span><span>{t.next}: <strong className="break-words font-semibold">{showValue(change, "after")}</strong></span></dd></div>)}</dl>
    {affected > 0 && <div className="flex flex-col gap-sm bg-warning-surface p-lg text-body-sm"><p>{t.affectedPrefix} <strong>{formatCount(affected)} {t.tickets}</strong>.</p><p>{t.notifyHint}</p></div>}{hasImmediate && <p className="text-body-sm text-ink-subtle">{t.immediate}</p>}
    <form noValidate onSubmit={(event) => { event.preventDefault(); onSubmit(); }} className="flex flex-col gap-lg"><div className="flex flex-col gap-sm"><label htmlFor="change-reason" className="text-label-md">{t.reason}</label><textarea autoFocus id="change-reason" rows={3} required maxLength={2000} value={reason} onChange={(event) => onReasonChange(event.target.value)} onBlur={onReasonBlur} disabled={pending} aria-invalid={reasonInvalid} aria-describedby={reasonInvalid ? "change-reason-error" : undefined} className={`${CREATOR_INPUT} resize-y`} />{reasonInvalid && <p id="change-reason-error" className="text-body-sm text-danger">{t.reasonError}</p>}</div>{error && <p role="alert" className="text-body-sm text-danger">{t.saveError}</p>}<div className="flex flex-col-reverse justify-end gap-md sm:flex-row"><Button variant="secondary" size="compact" onClick={() => onOpenChange(false)} disabled={pending}>{t.keep}</Button><Button type="submit" size="compact" disabled={pending || !reason.trim()}>{pending ? t.submitting : t.submit}</Button></div></form>
  </Dialog></Modal></ModalOverlay>;
}
