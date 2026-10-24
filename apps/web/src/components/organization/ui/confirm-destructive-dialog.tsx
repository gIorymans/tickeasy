"use client";

import type { ReactNode } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Button } from "@/components/ui/button";

interface ConfirmDestructiveDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Says exactly what will happen, e.g. "Hủy suất diễn 19:30, T7 18/10/2026?". */
  title: string;
  /** Impact summary, buyer message, OTP step... */
  children: ReactNode;
  /** Specific verb, e.g. "Hủy suất diễn và hoàn tiền". */
  confirmLabel: string;
  /** Label while the action runs, e.g. "Đang hủy suất diễn...". */
  pendingLabel: string;
  /** Safe way out, e.g. "Giữ suất diễn". Receives the initial focus. */
  keepLabel: string;
  onConfirm: () => void;
  isPending?: boolean;
  /** Blocks the confirm button, e.g. while the required buyer message or OTP is missing. */
  isConfirmDisabled?: boolean;
  /** What went wrong and how to fix it; the dialog stays open with its inputs kept. */
  errorMessage?: string | null;
}

/**
 * Confirmation for a destructive action (cancel an event or session, remove a member, delete a
 * draft). Focus starts on the "Giữ" button, Esc closes it, the destructive button is the only
 * red `button-danger` and there is no yellow button (ORGANIZATION_DESIGN.md Accessibility).
 */
export function ConfirmDestructiveDialog({
  isOpen,
  onOpenChange,
  title,
  children,
  confirmLabel,
  pendingLabel,
  keepLabel,
  onConfirm,
  isPending = false,
  isConfirmDisabled = false,
  errorMessage,
}: ConfirmDestructiveDialogProps) {
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next);
      }}
      isKeyboardDismissDisabled={isPending}
      className="fixed inset-0 z-40 flex items-end justify-center bg-ink/40 md:items-center md:p-xl"
    >
      <Modal className="flex max-h-[90dvh] w-full max-w-reading-max flex-col rounded-t-md bg-surface shadow-overlay outline-none md:rounded-md">
        <Dialog role="alertdialog" className="flex min-h-0 flex-1 flex-col outline-none">
          <div className="flex min-h-0 flex-1 flex-col gap-lg overflow-y-auto p-lg sm:p-xl">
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
          <div className="flex flex-col-reverse gap-md border-t border-border p-lg pb-[calc(var(--spacing-lg)+env(safe-area-inset-bottom))] md:flex-row md:justify-end md:pb-lg">
            {/* Initial focus on the safe choice, never on the destructive one. */}
            <Button
              variant="secondary"
              size="compact"
              autoFocus
              disabled={isPending}
              onClick={() => onOpenChange(false)}
            >
              {keepLabel}
            </Button>
            <Button
              variant="danger"
              size="compact"
              disabled={isPending || isConfirmDisabled}
              onClick={onConfirm}
            >
              {isPending ? pendingLabel : confirmLabel}
            </Button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
