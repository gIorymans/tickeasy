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

/** One notification with separate accessible actions for navigation and marking read. */
export function NotificationItem({ item, isPending, pendingId, onRead, onNavigate }: {
  item: InAppNotificationDto;
  isPending: boolean;
  pendingId: string | null | undefined;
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
  return (
    <li className={cn("border-b border-border p-lg last:border-b-0", unread ? "bg-surface" : "bg-neutral")}>
      <article className="min-w-0 break-words">
        <div className="mb-sm flex flex-wrap items-center gap-x-md gap-y-xs text-label-sm text-ink-subtle">
          <span className={unread ? "text-ink" : undefined}>{unread ? copy.unreadLabel : copy.read}</span>
          <time dateTime={item.created_at}>{date}</time>
        </div>
        {href ? (
          <Link href={href} aria-disabled={isPending || undefined} className="block min-h-tap-min rounded-sm text-ink hover:underline"
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              if (!isPending) onNavigate(item, href);
            }}>
            <h3 className="text-label-lg">{item.title}</h3>
            <p className="mt-xs text-body-sm text-ink-muted">{item.body}</p>
          </Link>
        ) : <><h3 className="text-label-lg text-ink">{item.title}</h3><p className="mt-xs text-body-sm text-ink-muted">{item.body}</p></>}
        {unread && <button type="button" disabled={isPending} aria-label={`${copy.markOne}: ${item.title}`}
          className="mt-xs min-h-tap-min rounded-sm text-left text-label-md text-ink underline disabled:text-ink-subtle" onClick={() => onRead(item.id)}>
          {isPending && pendingId === item.id ? copy.marking : copy.markOne}
        </button>}
      </article>
    </li>
  );
}
