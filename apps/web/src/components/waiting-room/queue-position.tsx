import { useFormatter, useTranslations } from "next-intl";
import { useId } from "react";
import type { WaitingRoomEntry } from "@/types/waiting-room";

const SECONDS_PER_HOUR = 3_600;

/** Share of the queue already admitted since the buyer joined, 0 to 1. */
function queueProgress(entry: WaitingRoomEntry): number {
  if (entry.peopleAheadAtJoin <= 0) return 1;
  const passed = (entry.peopleAheadAtJoin - entry.peopleAhead) / entry.peopleAheadAtJoin;
  return Math.min(1, Math.max(0, passed));
}

/** Wait as a clock, `mm:ss` or `h:mm:ss` from one hour. */
function formatClock(totalSeconds: number): string {
  const hours = Math.floor(totalSeconds / SECONDS_PER_HOUR);
  const minutes = Math.floor((totalSeconds % SECONDS_PER_HOUR) / 60);
  const seconds = totalSeconds % 60;
  const pad = (value: number) => String(value).padStart(2, "0");
  return hours > 0 ? `${hours}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

/** One figure of the metrics grid: label, large value and a small caption. */
function QueueMetric({ label, value, caption, valueClassName }: {
  label: string;
  value: string;
  caption: string | null;
  valueClassName: string;
}) {
  return (
    <div className="flex flex-col items-center rounded-xl border border-slate-200/60 bg-slate-50 p-4 text-center">
      <dt className="mb-1 text-xs font-medium text-slate-500">{label}</dt>
      <dd className={`text-2xl font-black tracking-tight tabular-nums ${valueClassName}`}>{value}</dd>
      {caption && <dd className="mt-0.5 text-[11px] text-slate-400">{caption}</dd>}
    </div>
  );
}

/**
 * Place in the queue: status, headline, progress and the position and estimated wait figures.
 * Not a live region: screen readers hear the position through the throttled announcement of the
 * screen, so the figures can refresh on every update without being read out.
 */
export function QueuePosition({ entry }: { entry: WaitingRoomEntry }) {
  const t = useTranslations("WaitingRoom");
  const format = useFormatter();
  const headingId = useId();
  const progress = queueProgress(entry);
  const percent = Math.round(progress * 100);
  const percentText = format.number(progress, { style: "percent", maximumFractionDigits: 0 });
  const eta = entry.estimatedWaitSeconds;

  return (
    <section aria-labelledby={headingId}>
      <div className="mb-8 space-y-2 text-center">
        <div className="inline-flex items-center rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          <span aria-hidden className="mr-2 size-2 shrink-0 rounded-full bg-indigo-600 motion-safe:animate-ping" />
          {t("statusWaiting")}
        </div>
        <h2 id={headingId} className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          {entry.peopleAhead > 0 ? t("almostThere") : t("nextInLine")}
        </h2>
        <p className="text-xs text-slate-500 sm:text-sm">{t("keepOpen")}</p>
      </div>

      <div className="mb-8 space-y-2">
        <div className="flex justify-between text-xs font-semibold">
          <span className="text-slate-500">{t("progressLabel")}</span>
          <span className="text-indigo-600 tabular-nums">{percentText}</span>
        </div>
        <div
          role="progressbar"
          aria-label={t("progressLabel")}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-valuetext={t("progressValue", { percent: percentText })}
          className="h-3 w-full overflow-hidden rounded-full border border-slate-200 bg-slate-100 p-0.5"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-indigo-600 shadow-sm transition-all duration-500 ease-out"
            style={{ width: `${percent}%` }}
          />
        </div>
      </div>

      <dl className="grid grid-cols-2 gap-4">
        <QueueMetric
          label={t("positionLabel")}
          value={`#${format.number(entry.peopleAhead + 1)}`}
          caption={
            entry.peopleAhead > 0
              ? `${format.number(entry.peopleAhead)} ${t("peopleAhead", { count: entry.peopleAhead })}`
              : null
          }
          valueClassName="text-slate-900"
        />
        <QueueMetric
          label={t("etaLabel")}
          value={eta === null ? t("eta.unknown") : t("etaClock", { clock: formatClock(eta) })}
          caption={eta === null ? null : eta >= SECONDS_PER_HOUR ? t("etaClockUnitHours") : t("etaClockUnit")}
          valueClassName="text-emerald-600"
        />
      </dl>
    </section>
  );
}
