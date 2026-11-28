"use client";

import type { ReactNode } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Button } from "@/components/ui/button";

interface BookingDialogProps {
  isOpen: boolean;
  title: string;
  children: ReactNode;
  /** Safe choice that keeps the booking going; receives the initial focus. */
  primaryLabel: string;
  onPrimary: () => void;
  /** The alternative (leave, cancel the hold). */
  secondaryLabel: string;
  onSecondary: () => void;
  /** True while the secondary action runs; both buttons are locked. */
  isSecondaryPending?: boolean;
  secondaryPendingLabel?: string;
  /** Same for the primary action, when it is the one that does work. */
  isPrimaryPending?: boolean;
  primaryPendingLabel?: string;
  /** What went wrong and how to fix it; the dialog stays open. */
  errorMessage?: string | null;
  /** Esc and a tap outside run this; omit to force a choice. */
  onDismiss?: () => void;
}

/**
 * Two-choice confirmation of the booking flow (leave the page, cancel the hold, resume an earlier
 * hold) and of a ticket cancellation. Bottom sheet on phones, centred dialog from 768px; the yellow
 * button is the safe choice because it keeps the booking or the tickets (DESIGN.md: yellow marks
 * the next step).
 */
export function BookingDialog({
  isOpen,
  title,
  children,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
  isSecondaryPending = false,
  secondaryPendingLabel,
  isPrimaryPending = false,
  primaryPendingLabel,
  errorMessage,
  onDismiss,
}: BookingDialogProps) {
  const isBusy = isSecondaryPending || isPrimaryPending;
  const isDismissable = onDismiss !== undefined && !isBusy;

  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(next) => {
        if (!next && isDismissable) onDismiss();
      }}
      isDismissable={isDismissable}
      isKeyboardDismissDisabled={!isDismissable}
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/55 data-[entering]:animate-overlay-in data-[exiting]:animate-overlay-out md:items-center md:p-xl"
    >
      <Modal className="flex max-h-[90dvh] w-full max-w-reading-max flex-col rounded-t-md bg-surface shadow-overlay outline-none data-[entering]:animate-sheet-in data-[exiting]:animate-sheet-out md:rounded-md md:data-[entering]:animate-none md:data-[exiting]:animate-none">
        <Dialog role="alertdialog" className="flex min-h-0 flex-1 flex-col outline-none">
          <div className="flex min-h-0 flex-1 flex-col gap-md overflow-y-auto p-xl">
            <Heading slot="title" className="text-headline-sm text-ink">
              {title}
            </Heading>
            {children}
            {errorMessage && (
              <p role="alert" className="text-body-sm text-danger">
                {errorMessage}
              </p>
            )}
          </div>
          <div className="flex flex-col gap-md border-t border-border p-lg pb-[calc(var(--spacing-lg)+env(safe-area-inset-bottom))] md:flex-row-reverse md:justify-start md:pb-lg">
            <Button autoFocus disabled={isBusy} onClick={onPrimary}>
              {isPrimaryPending && primaryPendingLabel ? primaryPendingLabel : primaryLabel}
            </Button>
            <Button variant="secondary" disabled={isBusy} onClick={onSecondary}>
              {isSecondaryPending && secondaryPendingLabel ? secondaryPendingLabel : secondaryLabel}
            </Button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
