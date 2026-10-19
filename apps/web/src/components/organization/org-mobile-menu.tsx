"use client";

import { Bell, Check, Menu as MenuIcon, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { ROUTES } from "@/config/routes";
import { useLogout } from "@/hooks/use-logout";
import { useUnreadNotificationCount } from "@/hooks/use-unread-notification-count";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { isOrgNavItemActive, type OrgNavItem } from "@/lib/organization/permissions";
import type { OrgMembership } from "@/types/organization";
import { OrgIdentity } from "./org-identity";

const SHEET_LINK_CLASS =
  "flex h-tap-min w-full items-center gap-sm px-lg text-body-md text-ink hover:bg-neutral";

interface OrgMobileMenuProps {
  membership: OrgMembership;
  items: OrgNavItem[];
  pathname: string;
}

/**
 * Phone menu: a bottom sheet with the organization sections, then notifications, language,
 * the way back to the buyer space and sign out, which the compact header has no room for.
 */
export function OrgMobileMenu({ membership, items, pathname }: OrgMobileMenuProps) {
  const t = useTranslations("OrgHeader");
  const tHeader = useTranslations("Header");
  const tPages = useTranslations("OrgPages");
  const [isOpen, setIsOpen] = useState(false);
  const logout = useLogout();
  const { data: unreadCount = 0 } = useUnreadNotificationCount(true);
  const close = () => setIsOpen(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={t("openMenu")}
        aria-expanded={isOpen}
        className="inline-flex size-tap-min shrink-0 items-center justify-center rounded-sm text-ink"
      >
        <MenuIcon aria-hidden size={24} strokeWidth={1.75} />
      </button>
      <ModalOverlay
        isOpen={isOpen}
        onOpenChange={setIsOpen}
        isDismissable
        className="fixed inset-0 z-40 bg-ink/40 data-[entering]:animate-overlay-in data-[exiting]:animate-overlay-out"
      >
        <Modal className="fixed inset-x-0 bottom-0 flex max-h-[85dvh] flex-col rounded-t-md bg-surface shadow-overlay outline-none data-[entering]:animate-sheet-in data-[exiting]:animate-sheet-out">
          <Dialog className="flex min-h-0 flex-1 flex-col outline-none">
            <div className="flex items-center justify-between gap-md border-b border-border py-xs pr-xs pl-lg">
              <Heading slot="title" className="text-headline-sm text-ink">
                {t("menuTitle")}
              </Heading>
              <button
                type="button"
                onClick={close}
                aria-label={t("closeMenu")}
                className="inline-flex size-tap-min items-center justify-center rounded-sm text-ink"
              >
                <X aria-hidden size={20} strokeWidth={1.75} />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]">
              <div className="border-b border-border p-lg">
                <OrgIdentity membership={membership} />
              </div>
              <nav aria-label={t("navLabel")} className="border-b border-border py-xs">
                <ul>
                  {items.map((item) => {
                    const isActive = isOrgNavItemActive(item, pathname);
                    return (
                      <li key={item.key}>
                        <Link
                          href={item.href}
                          onClick={close}
                          aria-current={isActive ? "page" : undefined}
                          className={cn(SHEET_LINK_CLASS, "justify-between", isActive && "text-label-lg")}
                        >
                          <span>{tPages(item.key)}</span>
                          {isActive && <Check aria-hidden size={20} strokeWidth={1.75} />}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </nav>
              <ul className="py-xs">
                <li>
                  <Link href={ROUTES.notifications} onClick={close} className={SHEET_LINK_CLASS}>
                    <Bell aria-hidden size={20} strokeWidth={1.75} />
                    <span>
                      {unreadCount > 0
                        ? tHeader("notificationsUnread", { count: unreadCount })
                        : tHeader("notifications")}
                    </span>
                  </Link>
                </li>
                {/* 12px plus the switcher's own 4px lines its icon up with the 16px rows. */}
                <li className="px-md">
                  <LocaleSwitcher />
                </li>
                <li>
                  <Link href={ROUTES.home} onClick={close} className={SHEET_LINK_CLASS}>
                    {t("switchToBuyer")}
                  </Link>
                </li>
                <li className="relative">
                  <button
                    type="button"
                    onClick={() => logout.mutate()}
                    disabled={logout.isPending}
                    className={cn(SHEET_LINK_CLASS, "disabled:text-ink-muted")}
                  >
                    {logout.isPending ? tHeader("loggingOut") : tHeader("logout")}
                  </button>
                  {logout.isError && (
                    <p role="alert" className="px-lg pb-md text-body-sm text-danger">
                      {tHeader("logoutFailed")}
                    </p>
                  )}
                </li>
              </ul>
            </div>
          </Dialog>
        </Modal>
      </ModalOverlay>
    </>
  );
}
