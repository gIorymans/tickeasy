"use client";

import { useEventFormatters } from "./use-event-formatters";

/**
 * Short instants shown on tickets, as `{ time, date }` for messages such as
 * "Mã QR mở lúc 19:30, 17/10" or "QR code opens at 7:30 PM, 17 Oct".
 */
export function useTicketFormatters() {
  const { describeDate, formatTime, formatDateTime } = useEventFormatters();

  /** @param instant UTC ISO 8601 or epoch milliseconds */
  const timeAndDay = (instant: string | number): { time: string; date: string } => {
    const isoUtc = typeof instant === "number" ? new Date(instant).toISOString() : instant;
    return { time: formatTime(isoUtc), date: describeDate(isoUtc).dayMonth };
  };

  return { describeDate, formatTime, formatDateTime, timeAndDay };
}
