"use client";

import type { ComponentProps } from "react";
import { useAutoDismiss } from "@/hooks/use-auto-dismiss";
import { cn } from "@/lib/cn";
import { AdminNotice } from "./admin-notice";

const BAR_TONE = {
  info: "bg-admin-info",
  warning: "bg-admin-warning",
  danger: "bg-admin-danger",
  success: "bg-admin-success",
} as const;

interface AdminTimedNoticeProps extends ComponentProps<typeof AdminNotice> {
  /** How long the notice stays, in milliseconds. */
  durationMs?: number;
  onDismiss: () => void;
}

/**
 * Notice that closes by itself after `durationMs` (5s by default), with a bar along its bottom
 * edge shrinking to show the time left. Hovering or focusing it pauses the countdown.
 * Remount it (change its `key`) to restart the countdown for a new message.
 */
export function AdminTimedNotice({ durationMs = 5_000, onDismiss, tone, className, ...notice }: AdminTimedNoticeProps) {
  const { paused, setPaused } = useAutoDismiss(durationMs, onDismiss);
  return (
    <div
      className="relative overflow-hidden rounded-admin-sm"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
      }}
    >
      <AdminNotice tone={tone} className={className} {...notice} />
      <span
        aria-hidden
        className={cn("absolute inset-x-0 bottom-0 h-0.5 origin-left animate-admin-countdown motion-reduce:hidden", BAR_TONE[tone])}
        style={{ animationDuration: `${durationMs}ms`, animationPlayState: paused ? "paused" : "running" }}
      />
    </div>
  );
}
