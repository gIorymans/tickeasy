"use client";

import { ArrowRight, Bell, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Button, Dialog, DialogTrigger, Heading, Popover } from "react-aria-components";
import { NotificationInbox } from "@/components/notifications/notification-inbox";
import { notificationCopy } from "@/components/notifications/notification-copy";
import { ROUTES } from "@/config/routes";
import { useUnreadNotificationCount } from "@/hooks/use-unread-notification-count";
import { Link, usePathname } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";

const MAX_BADGE_COUNT = 99;

/** Desktop bell opens an accessible popover; phones navigate to the full inbox. */
export function NotificationBell() {
  const t = useTranslations("Header");
  const copy = notificationCopy(useLocale() as AppLocale);
  const { data: unreadCount = 0 } = useUnreadNotificationCount(true);
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  useEffect(() => {
    const query = window.matchMedia("(min-width: 768px)");
    const closeOnMobile = () => { if (!query.matches) setIsOpen(false); };
    query.addEventListener("change", closeOnMobile);
    return () => query.removeEventListener("change", closeOnMobile);
  }, []);
  const label = unreadCount > 0 ? t("notificationsUnread", { count: unreadCount }) : t("notifications");
  const icon = <>
    <Bell aria-hidden size={24} strokeWidth={1.75} />
    {unreadCount > 0 && <span aria-hidden className="absolute top-xs right-0 inline-flex h-lg min-w-lg items-center justify-center rounded-sm bg-ink px-xs text-label-sm text-on-ink">
      {unreadCount > MAX_BADGE_COUNT ? `${MAX_BADGE_COUNT}+` : unreadCount}
    </span>}
  </>;
  const bellClass = "relative inline-flex size-tap-min items-center justify-center rounded-sm text-ink";
  return <>
    <Link href={ROUTES.notifications} aria-label={label} aria-current={pathname === ROUTES.notifications ? "page" : undefined} className={`${bellClass} md:hidden`}>{icon}</Link>
    <div className="hidden md:block">
      <DialogTrigger isOpen={isOpen} onOpenChange={setIsOpen}>
        <Button aria-label={label} className={bellClass}>{icon}</Button>
        <Popover placement="bottom end" offset={8} className="z-40 w-[min(480px,calc(100vw-32px))] overflow-hidden rounded-md bg-surface shadow-overlay outline-none">
          <Dialog className="flex max-h-[min(560px,calc(100dvh-96px))] flex-col outline-none">
            <div className="flex shrink-0 items-center justify-between gap-lg border-b border-border px-lg py-sm">
              <Heading slot="title" className="text-headline-sm text-ink">{copy.title}</Heading>
              <Button aria-label={copy.close} onPress={() => setIsOpen(false)} className="flex size-tap-min items-center justify-center rounded-sm text-ink"><X aria-hidden size={20} strokeWidth={1.75} /></Button>
            </div>
            <div className="min-h-0 overflow-y-auto"><NotificationInbox compact onNavigate={() => setIsOpen(false)} /></div>
            <Link href={ROUTES.notifications} onClick={() => setIsOpen(false)} className="flex min-h-tap-min shrink-0 items-center justify-between border-t border-border px-lg py-md text-label-md text-ink hover:bg-neutral"><span>{copy.viewAll}</span><ArrowRight aria-hidden size={20} strokeWidth={1.75} /></Link>
          </Dialog>
        </Popover>
      </DialogTrigger>
    </div>
  </>;
}
