"use client";

import type { ReactNode } from "react";
import { X } from "lucide-react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Button } from "@/components/ui/button";
import { IconButton } from "../ui/icon-button";

/**
 * Popup for editing one draft item in place. Changes are written to the draft as they are typed, so
 * closing (Done, the close icon, Escape or the backdrop) never discards input.
 */
export function EditorDialog({ isOpen, onClose, title, closeLabel, doneLabel, children }: {
  isOpen: boolean; onClose: () => void; title: string; closeLabel: string; doneLabel: string; children: ReactNode;
}) {
  return <ModalOverlay isOpen={isOpen} onOpenChange={(open) => { if (!open) onClose(); }} isDismissable className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-lg">
    <Modal className="flex max-h-[calc(100dvh-var(--spacing-2xl))] w-full max-w-reading-max flex-col rounded-sm bg-surface outline-none">
      <Dialog className="flex min-h-0 flex-col outline-none">
        <header className="flex items-center justify-between gap-sm border-b border-border px-lg py-md sm:px-xl"><Heading slot="title" className="min-w-0 break-words text-headline-sm">{title}</Heading><IconButton icon={X} label={closeLabel} onClick={onClose} /></header>
        <div className="min-h-0 overflow-y-auto px-lg sm:px-xl">{children}</div>
        <footer className="flex justify-end border-t border-border px-lg py-md sm:px-xl"><Button size="compact" onClick={onClose}>{doneLabel}</Button></footer>
      </Dialog>
    </Modal>
  </ModalOverlay>;
}
