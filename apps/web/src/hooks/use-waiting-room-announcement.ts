"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import type { WaitingRoomView } from "./use-waiting-room";
import { useWaitTimeFormat } from "./use-wait-time-format";

/** Shortest gap between two spoken position updates; the number itself refreshes every poll. */
const POSITION_ANNOUNCE_INTERVAL_MS = 60_000;

/**
 * Text of the waiting room's single polite live region. State changes (reconnecting, admitted,
 * sold out...) are read at once; the position is read when first known and then at most once a
 * minute, so a screen reader is not interrupted on every poll.
 * @param view current waiting room state
 * @param updatedAt epoch milliseconds of the last successful update
 */
export function useWaitingRoomAnnouncement(view: WaitingRoomView, updatedAt: number): string {
  const t = useTranslations("WaitingRoom");
  const formatWaitTime = useWaitTimeFormat();
  const [position, setPosition] = useState<{ at: number; text: string } | null>(null);

  if (view.kind === "waiting" && view.connection !== "online") {
    // Connection messages take the region; the position is read afresh once updates resume.
    if (position) setPosition(null);
  } else if (view.kind === "waiting" && updatedAt > 0) {
    const isDue = !position || updatedAt - position.at >= POSITION_ANNOUNCE_INTERVAL_MS;
    if (isDue) {
      const { peopleAhead, estimatedWaitSeconds } = view.entry;
      const eta = formatWaitTime(estimatedWaitSeconds);
      // State adjusted during render: the next render sees the stored timestamp and stops here.
      setPosition({
        at: updatedAt,
        text:
          peopleAhead > 0
            ? t("announcePosition", { count: peopleAhead, eta })
            : t("announceNextInLine", { eta }),
      });
    }
  }

  switch (view.kind) {
    case "preQueue":
      if (view.connection === "reconnecting") return t("reconnecting.title");
      if (view.connection === "reconnected") return t("reconnected");
      return t("preQueue.title");
    case "waiting":
      if (view.connection === "reconnecting") return t("reconnecting.title");
      if (view.connection === "reconnected") return t("reconnected");
      if (view.entry.salesPaused) return t("paused.title");
      return position?.text ?? "";
    case "admitted":
      return `${t("admitted.title")}. ${t("admitted.body")}`;
    case "closed":
      return view.entry.status === "CANCELLED" ? t("closed.CANCELLED.title") : t("closed.SOLD_OUT.title");
    case "otherTab":
      return t("otherTab.title");
    case "lost":
      return t("lost.title");
    case "failed":
      return t("failed.title");
    case "notFound":
      return t("notFound.title");
    case "notOpen":
      return t("notOpen.title");
    case "joining":
      return view.isReconnecting ? t("joiningRetry") : "";
    case "checking":
      return "";
  }
}
