"use client";

import { useLocale } from "next-intl";
import type { AppLocale } from "@/i18n/routing";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import type { InAppNotificationDto } from "@/types/notification";
import { notificationCopy } from "./notification-copy";

/** Only same-origin app paths may be supplied by the notification payload. */
function appHref(value: string | null): string | null {
  if (!value || !value.startsWith("/") || value.startsWith("//") || /[\\\r\n]/.test(value)) return null;
  return value;
}

/** The entire row opens its destination and records a read receipt. */
export function NotificationItem({ item, isPending, compact = false, onRead, onNavigate }: {
  item: InAppNotificationDto;
  isPending: boolean;
  compact?: boolean;
  onRead: (id: string) => void;
  onNavigate: (item: InAppNotificationDto, href: string) => void;
}) {
  const locale = useLocale() as AppLocale;
  const copy = notificationCopy(locale);
  const unread = item.read_at === null;
  const href = appHref(item.link_url);
  const date = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", {
    timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", hour12: false,
  }).format(new Date(item.created_at));
  const content = <>
        <div className="mb-xs flex flex-wrap items-center gap-x-md gap-y-xs text-label-sm text-ink-subtle">
          <span className={cn("size-1.5 shrink-0 rounded-full", unread ? "bg-danger" : "bg-border-strong")}>
            <span className="sr-only">{unread ? copy.unreadLabel : copy.read}</span>
          </span>
          <time dateTime={item.created_at}>{date}</time>
        </div>
        <h3 className={cn("text-label-lg text-ink", compact && "line-clamp-1")}>{item.title}</h3>
        <p className={cn("mt-xs text-body-sm text-ink-muted", compact && "line-clamp-2")}>{item.body}</p>
  </>;
  const rowClass = "block w-full min-w-0 break-words px-lg py-md text-left no-underline transition-colors hover:bg-neutral focus-visible:outline-2 focus-visible:outline-info focus-visible:-outline-offset-2";
  return (
    <li className={cn("border-b border-border last:border-b-0", unread ? "bg-surface" : "bg-neutral/50")}>
        {href ? (
          <Link href={href} aria-disabled={isPending || undefined} className={rowClass}
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              if (!isPending) onNavigate(item, href);
            }}>
            {content}
          </Link>
        ) : <button type="button" disabled={isPending || !unread} className={rowClass} onClick={() => onRead(item.id)}>{content}</button>}
    </li>
  );
}
