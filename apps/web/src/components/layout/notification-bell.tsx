"use client";

import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import { ROUTES } from "@/config/routes";
import { useUnreadNotificationCount } from "@/hooks/use-unread-notification-count";
import { Link } from "@/i18n/navigation";

const MAX_BADGE_COUNT = 99;

/** Bell linking to notifications, with the unread count. Only rendered for signed-in buyers. */
export function NotificationBell() {
  const t = useTranslations("Header");
  const { data: unreadCount = 0 } = useUnreadNotificationCount(true);
  const hasUnread = unreadCount > 0;
  const badge = unreadCount > MAX_BADGE_COUNT ? `${MAX_BADGE_COUNT}+` : String(unreadCount);

  return (
    <Link
      href={ROUTES.notifications}
      aria-label={hasUnread ? t("notificationsUnread", { count: unreadCount }) : t("notifications")}
      className="relative inline-flex size-tap-min items-center justify-center rounded-sm text-ink"
    >
      <Bell aria-hidden size={24} strokeWidth={1.75} />
      {hasUnread && (
        <span
          aria-hidden
          className="absolute top-xs right-0 inline-flex h-lg min-w-lg items-center justify-center rounded-sm bg-ink px-xs text-label-sm text-on-ink"
        >
          {badge}
        </span>
      )}
    </Link>
  );
}
