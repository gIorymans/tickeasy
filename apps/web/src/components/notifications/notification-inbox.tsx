"use client";

import { useLocale } from "next-intl";
import { ROUTES } from "@/config/routes";
import { useNotifications } from "@/hooks/use-notifications";
import { Link, useRouter } from "@/i18n/navigation";
import type { AppLocale } from "@/i18n/routing";
import type { InAppNotificationDto } from "@/types/notification";
import { notificationCopy } from "./notification-copy";
import { NotificationItem } from "./notification-item";

const ACTION_CLASS = "min-h-tap-min rounded-sm px-md text-label-md text-ink transition-colors hover:bg-neutral disabled:text-ink-subtle";

/** Buyer inbox shared between the desktop dialog and the full notification page. */
export function NotificationInbox({ onNavigate, compact = false }: { onNavigate?: () => void; compact?: boolean }) {
  const locale = useLocale() as AppLocale;
  const copy = notificationCopy(locale);
  const router = useRouter();
  const { list, count, markRead, items } = useNotifications();
  const unreadCount = count.data;
  function navigate(item: InAppNotificationDto, href: string) {
    const go = () => { onNavigate?.(); router.push(href); };
    if (item.read_at) go();
    else markRead.mutate(item.id, { onSuccess: go });
  }
  if (list.isPending) return <p role="status" className="p-lg text-body-sm text-ink-subtle">{copy.loading}</p>;
  if (list.isError && !list.data) return (
    <div className="p-lg">
      <p role="alert" className="text-body-sm text-danger">{copy.loadError}</p>
      <button type="button" onClick={() => void list.refetch()} disabled={list.isFetching} className={ACTION_CLASS}>{list.isFetching ? copy.loading : copy.retry}</button>
    </div>
  );
  if (items.length === 0) return (
    <div className="p-xl">
      <p className="text-headline-sm text-ink">{copy.empty}</p>
      <p className="mt-sm text-body-sm text-ink-subtle">{copy.emptyHint}</p>
      <Link href={ROUTES.search} onClick={onNavigate} className="mt-lg inline-flex min-h-tap-min items-center rounded-sm border border-border-strong px-lg text-label-md text-ink">{copy.search}</Link>
    </div>
  );
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-lg border-b border-border px-lg py-sm">
        {unreadCount !== undefined && <p role="status" className="text-body-sm text-ink-subtle">{unreadCount > 0 ? copy.unread(unreadCount) : copy.caughtUp}</p>}
        {(unreadCount === undefined || unreadCount > 0) && <button type="button" disabled={markRead.isPending} onClick={() => markRead.mutate(null)} className={ACTION_CLASS}>
          {markRead.isPending && markRead.variables === null ? copy.marking : copy.markAll}
        </button>}
      </div>
      {markRead.isError && <p role="alert" className="bg-danger-surface px-lg py-md text-body-sm text-danger">{copy.updateError}</p>}
      {list.isRefetchError && <p role="alert" className="px-lg py-md text-body-sm text-danger">{copy.refreshedError}</p>}
      <ul aria-label={copy.title} className="list-none p-0">
        {items.map((item) => <NotificationItem key={item.id} item={item} compact={compact} isPending={markRead.isPending} onRead={(id) => markRead.mutate(id)} onNavigate={navigate} />)}
      </ul>
      {list.hasNextPage && <div className="border-t border-border p-lg">
        {list.isFetchNextPageError && <p role="alert" className="mb-sm text-body-sm text-danger">{copy.moreError}</p>}
        <button type="button" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()} className={ACTION_CLASS}>
          {list.isFetchingNextPage ? copy.loading : list.isFetchNextPageError ? copy.retry : copy.loadMore}
        </button>
      </div>}
    </>
  );
}
