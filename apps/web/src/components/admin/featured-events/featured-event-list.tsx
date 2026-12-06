"use client";

import { TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminDateTime } from "@/components/admin/ui/admin-cells";
import { AdminMoveButtons } from "@/components/admin/ui/admin-move-buttons";
import { cn } from "@/lib/cn";
import { formatDisplayCode } from "@/lib/format/display-code";
import type { FeaturedEventDto } from "@/types/admin";
import { FeaturedEventBanner } from "./featured-event-banner";
import { FeaturedEventStateTag, isProblemState, useEventName } from "./featured-event-cells";

interface FeaturedEventListProps {
  events: readonly FeaturedEventDto[];
  /** Ids being unpinned, whose buttons are locked. */
  pendingIds: ReadonlySet<string>;
  onMove: (id: string, toIndex: number) => void;
  onUnpin: (event: FeaturedEventDto) => void;
}

const HEAD = "h-admin-row-head border-b border-admin-border-strong bg-admin-table-header px-admin-md text-left text-admin-table-head whitespace-nowrap text-admin-ink-muted";
const CELL = "border-b border-admin-border px-admin-md py-admin-sm align-middle";

/** Pinned events in display order (TASK 16.1); a table from 768px, stacked cards below. */
export function FeaturedEventList({ events, pendingIds, onMove, onUnpin }: FeaturedEventListProps) {
  const t = useTranslations("AdminFeaturedEvents");
  const nameOf = useEventName();

  const warning = (event: FeaturedEventDto) =>
    isProblemState(event.state) ? (
      <p className="flex items-start gap-admin-xs text-admin-body-sm text-admin-warning">
        <TriangleAlert aria-hidden size={14} strokeWidth={1.75} className="mt-0.5 shrink-0" />
        {t(`warnings.${event.state}`)}
      </p>
    ) : null;

  const actions = (event: FeaturedEventDto, index: number) => {
    const name = nameOf(event);
    const isPending = pendingIds.has(event.id);
    return (
      <>
        <AdminMoveButtons
          name={name}
          index={index}
          count={events.length}
          disabled={isPending}
          onMove={(toIndex) => onMove(event.id, toIndex)}
        />
        <button
          type="button"
          onClick={() => onUnpin(event)}
          disabled={isPending}
          aria-label={t("unpinLabel", { name })}
          className={cn(adminButtonVariants({ variant: "ghost" }), "h-8 px-admin-sm")}
        >
          {t("unpin")}
        </button>
      </>
    );
  };

  const eventCell = (event: FeaturedEventDto) => (
    <div className="flex min-w-0 items-start gap-admin-md">
      <FeaturedEventBanner url={event.banner_url} name={nameOf(event)} />
      <div className="flex min-w-0 flex-col gap-admin-xs">
        <span className="break-words text-admin-body-md text-admin-ink">{nameOf(event)}</span>
        <span className="font-admin-mono text-admin-label-sm text-admin-ink-muted">{t("code", { code: formatDisplayCode("event", event.id) })}</span>
        {warning(event)}
      </div>
    </div>
  );

  return (
    <div className="rounded-admin-md border border-admin-border bg-admin-surface">
      <table className="w-full border-collapse text-admin-body-md max-md:hidden">
        <caption className="sr-only">{t("caption")}</caption>
        <thead>
          <tr>
            <th scope="col" className={HEAD}>
              {t("columns.order")}
            </th>
            <th scope="col" className={HEAD}>
              {t("columns.event")}
            </th>
            <th scope="col" className={HEAD}>
              {t("columns.organizer")}
            </th>
            <th scope="col" className={cn(HEAD, "text-right")}>
              {t("columns.nextSession")}
            </th>
            <th scope="col" className={HEAD}>
              {t("columns.state")}
            </th>
            <th scope="col" className={cn(HEAD, "text-right")}>
              {t("columns.actions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {events.map((event, index) => (
            <tr key={event.id} className={cn(isProblemState(event.state) && "bg-admin-warning-surface/40")}>
              <td className={cn(CELL, "text-admin-number-md")}>{index + 1}</td>
              <td className={cn(CELL, "min-w-[20rem]")}>{eventCell(event)}</td>
              <td className={cn(CELL, "break-words text-admin-ink")}>{event.organizer_name ?? "—"}</td>
              <td className={cn(CELL, "text-right whitespace-nowrap")}>
                <AdminDateTime value={event.next_session_at} />
              </td>
              <td className={cn(CELL, "whitespace-nowrap")}>
                <FeaturedEventStateTag state={event.state} />
              </td>
              <td className={cn(CELL, "text-right whitespace-nowrap")}>
                <span className="inline-flex gap-admin-xs">{actions(event, index)}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <ol aria-label={t("caption")} className="divide-y divide-admin-border md:hidden">
        {events.map((event, index) => (
          <li
            key={event.id}
            className={cn("flex flex-col gap-admin-sm p-admin-md", isProblemState(event.state) && "bg-admin-warning-surface/40")}
          >
            <div className="flex items-start gap-admin-sm">
              <span className="text-admin-number-md text-admin-ink-muted">{index + 1}.</span>
              {eventCell(event)}
            </div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-admin-md gap-y-admin-xs text-admin-body-sm">
              <dt className="text-admin-ink-muted">{t("columns.organizer")}</dt>
              <dd className="min-w-0 text-right break-words text-admin-ink">{event.organizer_name ?? "—"}</dd>
              <dt className="text-admin-ink-muted">{t("columns.nextSession")}</dt>
              <dd className="text-right">
                <AdminDateTime value={event.next_session_at} />
              </dd>
              <dt className="text-admin-ink-muted">{t("columns.state")}</dt>
              <dd className="text-right">
                <FeaturedEventStateTag state={event.state} />
              </dd>
            </dl>
            <div className="flex flex-wrap gap-admin-xs">{actions(event, index)}</div>
          </li>
        ))}
      </ol>
    </div>
  );
}
