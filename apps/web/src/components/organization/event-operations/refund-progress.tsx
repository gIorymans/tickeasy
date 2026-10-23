"use client";

import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { fetchOrgCancellationRefunds } from "@/services/org-event-operations-service";
import type { OrgEvent } from "@/types/organization";
import { SkeletonBlock } from "../ui/skeleton-block";
import { useOperationsCopy } from "./operations-copy";

/** Shows backend batch results, with an explicit refresh and no invented completion estimate. */
export function RefundProgress({ event }: { event: OrgEvent }) {
  const t = useOperationsCopy();
  const f = useOrgFormatters();
  const query = useQuery({ queryKey: ["org", "cancellation-refunds", event.id], queryFn: () => fetchOrgCancellationRefunds(event.id), retry: false });
  const labels = { PREPARING: t.preparing, PROCESSING: t.processing, COMPLETED: t.done, COMPLETED_WITH_FAILURES: t.failures };
  const batches = query.data?.data;
  return <section aria-labelledby="cancellation-refunds-title" className="flex min-w-0 flex-col gap-lg bg-surface p-lg">
    <div className="flex flex-wrap items-center justify-between gap-sm"><h2 id="cancellation-refunds-title" className="text-headline-sm">{t.progress}</h2><Button variant="tertiary" size="compact" className="px-0" disabled={query.isFetching} onClick={() => void query.refetch()}>{query.isFetching ? t.refreshing : t.refresh}</Button></div>
    {query.isPending && <div role="status" className="flex flex-col gap-sm"><p className="text-body-sm">{t.loadingRefunds}</p><SkeletonBlock className="h-3xl" /></div>}
    {query.isError && <p role="alert" className="text-body-sm text-danger">{t.refundLoadError}</p>}
    {batches?.length === 0 && <p className="text-body-sm text-ink-subtle">{t.noRefunds}</p>}
    {batches?.map((batch) => {
      const session = event.sessions.find((item) => item.id === batch.session_id);
      return <article key={batch.id} className="flex min-w-0 flex-col gap-md border-t border-border pt-lg text-body-sm">
      <div className="flex flex-wrap justify-between gap-sm"><h3 className="text-label-md">{batch.session_id ? `${t.cancelSession}${session ? ` · ${f.formatTableDateTime(session.startsAt)}` : ""}` : t.allSessions}</h3><p className="text-label-md">{labels[batch.status]}</p></div>
      {batch.status === "PREPARING" && <p>{t.preparingHint}</p>}
      <dl className="grid gap-md sm:grid-cols-2"><div><dt className="text-ink-muted">{t.totalRefund}</dt><dd className="mt-xs text-price-md tabular-nums">{f.formatMoney(batch.total_additional_refund_amount)}</dd></div><div><dt className="text-ink-muted">{t.refunded}</dt><dd className="mt-xs text-price-md tabular-nums">{f.formatMoney(batch.refunded_amount)}</dd></div></dl>
      {batch.total_items > 0 && <div><p>{t.refunded} {f.formatCount(batch.succeeded_items)} / {f.formatCount(batch.total_items)} {t.orders} · {t.failed} {f.formatCount(batch.failed_items)}</p><progress aria-label={t.progress} value={batch.succeeded_items} max={batch.total_items} className="mt-sm h-[6px] w-full accent-ink" /></div>}
      <div className="flex flex-col gap-xs"><p className="text-label-md">{t.announcementSent}</p><p className="whitespace-pre-wrap break-words">{batch.announcement_text}</p></div>
    </article>; })}
  </section>;
}
