"use client";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Button } from "@/components/ui/button";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import type { BroadcastValues } from "@/types/org-broadcast";
import { useBroadcastCopy } from "./broadcast-copy";

/** Accessible final confirmation repeats the recipient count, channel, scope and scheduled instant. */
export function BroadcastConfirmDialog({ open, setOpen, values, count, scope, pending, error, onConfirm }: { open: boolean; setOpen: (open: boolean) => void; values: BroadcastValues; count: number; scope: string; pending: boolean; error: string | null; onConfirm: () => void }) {
  const t = useBroadcastCopy();
  const f = useOrgFormatters();
  return <ModalOverlay isOpen={open} onOpenChange={(next) => { if (!pending) setOpen(next); }} isKeyboardDismissDisabled={pending} className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 md:items-center md:p-xl">
    <Modal className="max-h-[90dvh] w-full max-w-reading-max overflow-y-auto rounded-t-md bg-surface p-lg shadow-overlay outline-none md:rounded-md md:p-xl">
      <Dialog className="flex flex-col gap-xl outline-none">
        <Heading slot="title" className="text-headline-sm">{values.scheduled_at ? t.confirmSchedule : t.confirm}</Heading>
        <p className="text-body-md">{t.confirmIntro} <strong>{f.formatCount(count)} {t.holders}</strong> {t.through} {values.channel === "EMAIL" ? "Email" : "SMS"}.</p>
        <dl className="flex flex-col gap-md text-body-sm">
          <div><dt className="text-ink-muted">{t.subject}</dt><dd className="break-words font-semibold">{values.title}</dd></div>
          <div><dt className="text-ink-muted">{t.scope}</dt><dd>{scope}</dd></div>
          <div><dt className="text-ink-muted">{t.time}</dt><dd>{values.scheduled_at ? `${f.formatTableDateTime(values.scheduled_at)} · ${t.timezone}` : t.now}</dd></div>
        </dl>
        <p className="text-body-sm text-ink-subtle">{t.estimated}</p>
        {error && <p role="alert" className="text-body-sm text-danger">{error}</p>}
        <div className="flex flex-col-reverse gap-md border-t border-border pt-lg md:flex-row md:justify-end">
          <Button variant="secondary" size="compact" autoFocus disabled={pending} onClick={() => setOpen(false)}>{t.edit}</Button>
          <Button size="compact" disabled={pending} onClick={onConfirm}>{pending ? t.sending : t.send}</Button>
        </div>
      </Dialog>
    </Modal>
  </ModalOverlay>;
}
