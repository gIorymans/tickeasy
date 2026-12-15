"use client";

import { useTranslations } from "next-intl";
import { useEffect, useId, useState } from "react";
import { formatCountdown, toDurationAttribute } from "@/lib/booking/countdown";
import type { WaitingRoomEntry } from "@/types/waiting-room";

/** Whole seconds until `isoUtc`, refreshed every second, never negative. */
function useSecondsUntil(isoUtc: string | null): number {
  const target = isoUtc ? Date.parse(isoUtc) : 0;
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!target) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => window.clearInterval(timer);
  }, [target]);

  return Math.max(0, Math.ceil((target - now) / 1_000));
}

/**
 * Entry that joined before the sale start (booking-reservation-business.md 4.4, 4.7): counts down
 * to the sale start, explains that the order is drawn at random then, and that leaving the page
 * for more than 2 minutes loses the place. Once the countdown ends it says the order is being drawn
 * until the gateway reports the place.
 */
export function PreQueueCountdown({ entry }: { entry: WaitingRoomEntry }) {
  const t = useTranslations("WaitingRoom.preQueue");
  const headingId = useId();
  const secondsLeft = useSecondsUntil(entry.saleStartAt);

  return (
    <section aria-labelledby={headingId}>
      <div className="mb-8 space-y-2 text-center">
        <div className="inline-flex items-center rounded-full border border-indigo-100 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          <span aria-hidden className="mr-2 size-2 shrink-0 rounded-full bg-indigo-600" />
          {t("status")}
        </div>
        <h2 id={headingId} className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
          {t("title")}
        </h2>
        <p className="text-xs text-slate-500 sm:text-sm">{t("body")}</p>
      </div>

      <div className="mb-6 flex flex-col items-center rounded-xl border border-slate-200/60 bg-slate-50 p-4 text-center">
        <p className="mb-1 text-xs font-medium text-slate-500">{t("countdownLabel")}</p>
        {secondsLeft > 0 ? (
          <time
            dateTime={toDurationAttribute(secondsLeft)}
            className="text-3xl font-black tracking-tight text-slate-900 tabular-nums"
          >
            {formatCountdown(secondsLeft)}
          </time>
        ) : (
          <p className="text-base font-semibold text-slate-900">{t("drawing")}</p>
        )}
      </div>

      <p className="text-center text-xs font-medium text-amber-800 sm:text-sm">{t("keepOpen")}</p>
    </section>
  );
}
