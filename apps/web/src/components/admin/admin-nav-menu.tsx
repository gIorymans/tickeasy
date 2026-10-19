"use client";

import { Menu as MenuIcon, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { cn } from "@/lib/cn";
import { AdminNav } from "./admin-nav";
import { ADMIN_ICON_CONTROL_CLASS } from "./ui/admin-button-variants";
import { ADMIN_OVERLAY_ROOT_CLASS } from "./ui/admin-overlay";

interface AdminNavMenuProps {
  /** Locale-free current path. */
  pathname: string;
  /** Language and account controls, shown only in the full-screen phone menu. */
  phoneExtras: ReactNode;
}

/**
 * Menu button and navigation overlay below 1280px: a drawer from the left from 768px to
 * 1279px, a full-screen menu below 768px. Following a link closes it.
 */
export function AdminNavMenu({ pathname, phoneExtras }: AdminNavMenuProps) {
  const t = useTranslations("AdminShell");
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={t("openMenu")}
        aria-expanded={isOpen}
        className={cn(
          "inline-flex shrink-0 items-center justify-center rounded-admin-sm text-admin-ink hover:bg-admin-row-hover xl:hidden",
          ADMIN_ICON_CONTROL_CLASS,
        )}
      >
        <MenuIcon aria-hidden size={20} strokeWidth={1.75} />
      </button>
      <ModalOverlay
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        isDismissable
        className={cn(
          ADMIN_OVERLAY_ROOT_CLASS,
          "fixed inset-0 z-40 bg-admin-ink/40 data-[entering]:animate-admin-fade-in data-[exiting]:animate-admin-fade-out",
        )}
      >
        <Modal
          className={cn(
            "fixed inset-0 flex flex-col bg-admin-surface outline-none",
            "md:right-auto md:w-admin-sidebar md:border-r md:border-admin-border md:shadow-admin-overlay",
            "data-[entering]:animate-admin-drawer-in data-[exiting]:animate-admin-drawer-out",
          )}
        >
          <Dialog className="flex min-h-0 flex-1 flex-col outline-none">
            <div className="flex h-admin-app-bar shrink-0 items-center justify-between gap-admin-md border-b border-admin-border pr-admin-xs pl-admin-lg">
              <Heading slot="title" className="text-admin-title-sm text-admin-ink">
                {t("menuTitle")}
              </Heading>
              <button
                type="button"
                onClick={close}
                aria-label={t("closeMenu")}
                className={cn(
                  "inline-flex items-center justify-center rounded-admin-sm text-admin-ink hover:bg-admin-row-hover",
                  ADMIN_ICON_CONTROL_CLASS,
                )}
              >
                <X aria-hidden size={20} strokeWidth={1.75} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
              <div className="flex items-center justify-between gap-admin-sm border-b border-admin-border px-admin-sm py-admin-xs md:hidden">
                {phoneExtras}
              </div>
              <AdminNav pathname={pathname} onNavigate={close} />
            </div>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  );
}
