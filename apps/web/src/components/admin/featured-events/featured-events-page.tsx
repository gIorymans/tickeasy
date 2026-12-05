"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { useFeaturedEvents, useRemoveFeaturedEvent, useReorderFeaturedEvents } from "@/hooks/use-admin-featured-events";
import type { FeaturedEventDto } from "@/types/admin";
import { AddFeaturedEventDialog } from "./add-featured-event-dialog";
import { isProblemState, useEventName } from "./featured-event-cells";
import { FeaturedEventList } from "./featured-event-list";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

type Feedback = { tone: "success" | "danger"; message: string } | null;

/** Screen Sự kiện nổi bật (TASK 16): pinned list with warnings, reorder, unpin, add by search. */
export function FeaturedEventsPage() {
  const describeError = useAdminErrorMessage();
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminFeaturedEvents");
  const nameOf = useEventName();
  const query = useFeaturedEvents();
  const reorder = useReorderFeaturedEvents();
  const remove = useRemoveFeaturedEvent();
  const [isAdding, setIsAdding] = useState(false);
  const [pendingIds, setPendingIds] = useState<ReadonlySet<string>>(new Set());
  const [feedback, setFeedback] = useState<Feedback>(null);
  // Read by screen readers after Up / Down, since the focused button stays in place.
  const [announcement, setAnnouncement] = useState("");

  const events = query.data ?? [];
  const problemCount = events.filter((event) => isProblemState(event.state)).length;

  const handleMove = (id: string, toIndex: number) => {
    const from = events.findIndex((event) => event.id === id);
    if (from === -1 || toIndex < 0 || toIndex >= events.length || toIndex === from) return;
    const next = events.map((event) => event.id);
    next.splice(from, 1);
    next.splice(toIndex, 0, id);
    setAnnouncement(t("moved", { name: nameOf(events[from]), position: toIndex + 1 }));
    reorder.mutate(next, { onError: (error) => setFeedback({ tone: "danger", message: describeError(error, t("reorderFailed")) }) });
  };

  const handleUnpin = (event: FeaturedEventDto) => {
    const name = nameOf(event);
    setPendingIds((current) => new Set(current).add(event.id));
    remove.mutate(event.id, {
      onSuccess: () => setFeedback({ tone: "success", message: t("unpinned", { name }) }),
      onError: (error) => setFeedback({ tone: "danger", message: describeError(error, t("unpinFailed", { name })) }),
      onSettled: () =>
        setPendingIds((current) => {
          const next = new Set(current);
          next.delete(event.id);
          return next;
        }),
    });
  };

  return (
    <AdminPage>
      <div className="flex flex-wrap items-start justify-between gap-admin-md">
        <AdminPageHeader
          title={tPages("featuredEvents")}
          description={query.data ? t("summary", { count: events.length }) : undefined}
        />
        <button
          type="button"
          onClick={() => setIsAdding(true)}
          disabled={!query.data}
          className={adminButtonVariants({ variant: "primary" })}
        >
          <Plus aria-hidden size={16} strokeWidth={1.75} />
          {t("add")}
        </button>
      </div>

      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      {feedback && (
        <AdminNotice
          tone={feedback.tone}
          message={feedback.message}
          action={
            <button type="button" onClick={() => setFeedback(null)} className={adminButtonVariants({ variant: "ghost" })}>
              {t("dismiss")}
            </button>
          }
        />
      )}

      {problemCount > 0 && <AdminNotice tone="warning" message={t("warningSummary", { count: problemCount })} />}

      {query.isPending && (
        <div role="status" className="flex flex-col gap-admin-sm rounded-admin-md border border-admin-border bg-admin-surface p-admin-md">
          <span className="sr-only">{t("loading")}</span>
          {Array.from({ length: 4 }, (_, index) => (
            <span key={index} aria-hidden className="block h-14 rounded-admin-sm bg-admin-table-header" />
          ))}
        </div>
      )}

      {query.isError && (
        <AdminNotice
          tone="danger"
          message={t("error")}
          action={
            <button
              type="button"
              onClick={() => void query.refetch()}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {t("retry")}
            </button>
          }
        />
      )}

      {query.data &&
        (events.length === 0 ? (
          <p className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg text-admin-body-md text-admin-ink-muted">
            {t("empty")}
          </p>
        ) : (
          <FeaturedEventList events={events} pendingIds={pendingIds} onMove={handleMove} onUnpin={handleUnpin} />
        ))}

      {isAdding && (
        <AddFeaturedEventDialog
          onClose={() => setIsAdding(false)}
          onPinned={(event) => {
            setIsAdding(false);
            setFeedback({ tone: "success", message: t("pinned", { name: nameOf(event) }) });
          }}
        />
      )}
    </AdminPage>
  );
}
