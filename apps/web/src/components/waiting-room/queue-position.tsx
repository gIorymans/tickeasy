import { useFormatter, useTranslations } from "next-intl";
import { useId } from "react";
import { WAITING_ROOM_POLL_MS } from "@/config/api";
import { useWaitTimeFormat } from "@/hooks/use-wait-time-format";
import type { WaitingRoomEntry } from "@/types/waiting-room";

/** Share of the queue already admitted since the buyer joined, 0 to 1. */
function queueProgress(entry: WaitingRoomEntry): number {
  if (entry.peopleAheadAtJoin <= 0) return 1;
  const passed = (entry.peopleAheadAtJoin - entry.peopleAhead) / entry.peopleAheadAtJoin;
  return Math.min(1, Math.max(0, passed));
}

/**
 * Thin ink bar of the queue progress (DESIGN.md `waiting-room-position`). Not a live region:
 * screen readers hear the position through the throttled announcement of the screen.
 */
function QueueProgressBar({ progress }: { progress: number }) {
  const t = useTranslations("WaitingRoom");
  const format = useFormatter();
  const percent = Math.round(progress * 100);

  return (
    <div
      role="progressbar"
      aria-label={t("progressLabel")}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={t("progressValue", {
        percent: format.number(progress, { style: "percent", maximumFractionDigits: 0 }),
      })}
      className="h-xs w-full overflow-hidden rounded-sm bg-border"
    >
      <div className="h-full bg-ink" style={{ width: `${percent}%` }} />
    </div>
  );
}

/**
 * Position block: buyers ahead (`stub-date`), progress bar, estimated wait and the instruction
 * to keep the page open. The number refreshes on every poll without being read out.
 */
export function QueuePosition({ entry }: { entry: WaitingRoomEntry }) {
  const t = useTranslations("WaitingRoom");
  const format = useFormatter();
  const formatWaitTime = useWaitTimeFormat();
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-lg bg-surface p-xl">
      <h2 id={headingId} className="sr-only">
        {t("positionHeading")}
      </h2>
      {entry.peopleAhead > 0 ? (
        <p className="flex flex-col gap-xs">
          <span className="text-stub-date text-ink">{format.number(entry.peopleAhead)}</span>
          <span className="text-body-md text-ink-muted">{t("peopleAhead", { count: entry.peopleAhead })}</span>
        </p>
      ) : (
        <p className="text-headline-sm text-ink">{t("nextInLine")}</p>
      )}
      <QueueProgressBar progress={queueProgress(entry)} />
      <dl className="flex flex-wrap items-baseline justify-between gap-x-md gap-y-xs">
        <dt className="text-body-sm text-ink-muted">{t("etaLabel")}</dt>
        <dd className="text-body-md text-ink tabular-nums">{formatWaitTime(entry.estimatedWaitSeconds)}</dd>
      </dl>
      <div className="flex flex-col gap-xs border-t border-border pt-lg">
        <p className="text-body-md text-ink">{t("keepOpen")}</p>
        <p className="text-body-sm text-ink-subtle">
          {t("autoRefresh", { seconds: WAITING_ROOM_POLL_MS / 1000 })}
        </p>
      </div>
    </section>
  );
}
