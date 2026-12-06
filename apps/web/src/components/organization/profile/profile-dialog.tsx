"use client";

import type { ReactNode } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { X } from "lucide-react";
import { IconButton } from "../ui/icon-button";

/** Accessible modal with trapped focus, Escape dismissal and organization surface tokens. */
export function ProfileDialog({ title, children, onClose, pending = false, closeLabel = "Đóng" }: { title: string; children: ReactNode; onClose: () => void; pending?: boolean; closeLabel?: string }) {
  return <ModalOverlay isOpen onOpenChange={(open) => { if (!open && !pending) onClose(); }} isKeyboardDismissDisabled={pending} className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 md:items-center md:p-xl">
    <Modal className="max-h-[90dvh] w-full max-w-reading-max overflow-y-auto rounded-t-md bg-surface shadow-overlay outline-none md:rounded-md">
      <Dialog className="flex flex-col gap-xl p-lg outline-none sm:p-xl">
        <div className="flex items-start justify-between gap-md"><Heading slot="title" className="text-headline-sm">{title}</Heading><IconButton icon={X} label={closeLabel} autoFocus disabled={pending} onClick={onClose} /></div>
        {children}
      </Dialog>
    </Modal>
  </ModalOverlay>;
}
