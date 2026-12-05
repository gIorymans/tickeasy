"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useState } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Button } from "@/components/ui/button";
import { useOrgSaleTransition } from "@/hooks/use-org-event-operations";
import { operationErrorMessage, useOperationsCopy } from "./operations-copy";

/** The pause warning preserves existing holds; resuming always requires confirmation. */
export function SalesStateAction({ eventId, paused }: { eventId: string; paused: boolean }) {
  const t = useOperationsCopy();
  const apiMessage = useApiErrorMessage();
  const [open, setOpen] = useState(false);
  const mutation = useOrgSaleTransition(eventId, !paused, () => setOpen(false));
  const label = paused ? t.resume : t.pause;
  return <>
    <Button variant={paused ? "primary" : "secondary"} size="compact" onClick={() => { mutation.reset(); setOpen(true); }}>{label}</Button>
    <ModalOverlay isOpen={open} onOpenChange={(next) => { if (!mutation.isPending) setOpen(next); }} isKeyboardDismissDisabled={mutation.isPending} className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 md:items-center md:p-xl">
      <Modal className="max-h-[90dvh] w-full max-w-reading-max overflow-y-auto rounded-t-md bg-surface shadow-overlay outline-none md:rounded-md">
        <Dialog role="alertdialog" className="flex flex-col gap-xl p-lg outline-none sm:p-xl">
          <Heading slot="title" className="text-headline-sm">{paused ? t.resumeTitle : t.pauseTitle}</Heading>
          <div className="flex flex-col gap-md bg-warning-surface p-lg text-body-sm"><p>{paused ? t.resumeBody : t.pauseBody}</p>{!paused && <><p>{t.pauseHolds}</p><p>{t.pauseVouchers}</p></>}</div>
          {mutation.isError && <p role="alert" className="text-body-sm text-danger">{operationErrorMessage(mutation.error, t, apiMessage(mutation.error))}</p>}
          <div className="flex flex-col-reverse justify-end gap-md sm:flex-row"><Button autoFocus variant="secondary" size="compact" disabled={mutation.isPending} onClick={() => setOpen(false)}>{paused ? t.keepPaused : t.keepSale}</Button><Button variant={paused ? "primary" : "secondary"} size="compact" disabled={mutation.isPending} onClick={() => mutation.mutate()}>{mutation.isPending ? paused ? t.resuming : t.pausing : label}</Button></div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  </>;
}
