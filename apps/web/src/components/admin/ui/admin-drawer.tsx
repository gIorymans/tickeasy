"use client";

import { ArrowUpRight, X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { ADMIN_ICON_CONTROL_CLASS, adminButtonVariants } from "./admin-button-variants";
import { ADMIN_OVERLAY_ROOT_CLASS } from "./admin-overlay";

interface AdminDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  /** Full record page; the drawer is only a quick look. */
  detailHref: string;
  children: ReactNode;
}

/**
 * `drawer`: 480px panel from the right for a quick look at a table row without leaving the list.
 * `Esc`, the close button or a press outside closes it; it always links the full record page.
 */
export function AdminDrawer({ isOpen, onClose, title, detailHref, children }: AdminDrawerProps) {
  const t = useTranslations("AdminUi.drawer");
  return (
    <ModalOverlay
      isOpen={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      isDismissable
      className={cn(
        ADMIN_OVERLAY_ROOT_CLASS,
        "fixed inset-0 z-40 bg-admin-ink/40 data-[entering]:animate-admin-fade-in data-[exiting]:animate-admin-fade-out",
      )}
    >
      {/* 480px is the `drawer` width of ADMIN_DESIGN.md; phones get the full width. */}
      <Modal className="fixed inset-y-0 right-0 flex w-full flex-col bg-admin-surface shadow-admin-overlay outline-none data-[entering]:animate-admin-drawer-end-in data-[exiting]:animate-admin-drawer-end-out md:w-[480px]">
        <Dialog className="flex min-h-0 flex-1 flex-col outline-none">
          <div className="flex items-start justify-between gap-admin-md border-b border-admin-border p-admin-lg md:px-admin-xl">
            <Heading slot="title" className="min-w-0 text-admin-title-sm break-words text-admin-ink">
              {title}
            </Heading>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("close")}
              className={cn(
                "inline-flex shrink-0 items-center justify-center rounded-admin-sm text-admin-ink hover:bg-admin-row-hover",
                ADMIN_ICON_CONTROL_CLASS,
              )}
            >
              <X aria-hidden size={20} strokeWidth={1.75} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden scrollbar-none p-admin-lg md:p-admin-xl">{children}</div>
          <div className="border-t border-admin-border p-admin-lg md:px-admin-xl">
            <Link href={detailHref} className={adminButtonVariants({ variant: "secondary" })}>
              {t("openDetail")}
              <ArrowUpRight aria-hidden size={16} strokeWidth={1.75} />
            </Link>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
