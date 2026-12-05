"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { Button } from "@/components/ui/button";
import { useOrgRefundRequests } from "@/hooks/use-org-event-operations";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import type { StatusTone } from "@/lib/organization/status-tone";
import type { RefundRequestDto, RefundRequestStatus } from "@/types/refund-requests";
import { SkeletonBlock } from "../ui/skeleton-block";
import { StatusTag } from "../ui/status-tag";
import { useOperationsCopy } from "./operations-copy";

const STATUS_TONE: Record<RefundRequestStatus, StatusTone> = {
  PENDING_APPROVAL: "waiting",
  APPROVED: "waiting",
  PROCESSING: "waiting",
  ACTION_REQUIRED: "attention",
  REJECTED: "negative",
  COMPLETED: "positive",
};

/**
 * Refund requests of the event with their status, scope and Tickeasy's decision. Hidden while the
 * event has none, so the profile stays quiet for events that were never cancelled.
 */
export function RefundRequestsSection({ eventId }: { eventId: string }) {
  const t = useOperationsCopy();
  const apiMessage = useApiErrorMessage();
  const query = useOrgRefundRequests(eventId);
  const requests = query.data?.content;
  if (requests?.length === 0) return null;
  return <section aria-labelledby="refund-requests-title" className="flex min-w-0 flex-col gap-lg bg-surface p-lg">
    <div className="flex flex-wrap items-center justify-between gap-sm">
      <h2 id="refund-requests-title" className="text-headline-sm">{t.requests}</h2>
      <Button variant="tertiary" size="compact" className="px-0" disabled={query.isFetching} onClick={() => void query.refetch()}>{query.isFetching ? t.refreshing : t.refresh}</Button>
    </div>
    {query.isPending && <div role="status" className="flex flex-col gap-sm"><p className="text-body-sm">{t.loadingRefunds}</p><SkeletonBlock className="h-3xl" /></div>}
    {query.isError && <p role="alert" className="text-body-sm text-danger">{apiMessage(query.error) ?? t.refundLoadError}</p>}
    {requests?.map((request) => <RefundRequestItem key={request.refundRequestId} request={request} />)}
  </section>;
}

function RefundRequestItem({ request }: { request: RefundRequestDto }) {
  const t = useOperationsCopy();
  const f = useOrgFormatters();
  const sessionLabel = (session: RefundRequestDto["sessions"][number]) =>
    `${t.sessionNo} ${session.sessionNo ?? "?"}${session.startsAt ? ` · ${f.formatTableDateTime(session.startsAt)}` : ""}`;
  const scope = request.scope === "EVENT" ? t.allSessions : request.sessions.map(sessionLabel).join("; ");
  return <article className="flex min-w-0 flex-col gap-md border-t border-border pt-lg text-body-sm">
    <div className="flex flex-wrap items-center justify-between gap-sm">
      <h3 className="min-w-0 break-words text-label-md">{scope}</h3>
      <StatusTag tone={STATUS_TONE[request.status]}>{t.status[request.status]}</StatusTag>
    </div>
    <p className="text-ink-muted">{t.statusHint[request.status]}</p>
    <dl className="grid gap-md sm:grid-cols-[auto_minmax(0,1fr)] sm:gap-x-lg">
      <dt className="text-ink-muted">{t.submittedAt}</dt><dd className="tabular-nums">{f.formatTableDateTime(request.submittedAt)}</dd>
      {request.scope === "EVENT" && <><dt className="text-ink-muted">{t.sessionsLabel}</dt><dd className="break-words">{request.sessions.map(sessionLabel).join("; ")}</dd></>}
      {request.pausedSessionIds.length > 0 && <><dt className="text-ink-muted">{t.pausedSessions}</dt><dd>{request.sessions.filter((session) => request.pausedSessionIds.includes(session.sessionId)).map(sessionLabel).join("; ")}</dd></>}
      <dt className="text-ink-muted">{t.requestReason}</dt><dd className="whitespace-pre-wrap break-words">{request.reason}</dd>
      <dt className="text-ink-muted">{t.announcementSent}</dt><dd className="whitespace-pre-wrap break-words">{request.announcementText}</dd>
      {request.review?.note && <><dt className="text-ink-muted">{t.adminNote}</dt><dd className="whitespace-pre-wrap break-words">{request.review.note}</dd></>}
    </dl>
  </article>;
}
