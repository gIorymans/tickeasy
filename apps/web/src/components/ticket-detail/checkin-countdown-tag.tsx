import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
/** Further away than this the tag only says the session is coming up. */
const UPCOMING_FROM_DAYS = 3;

interface CheckinCountdownTagProps {
  /** Epoch milliseconds, gateway time. */
  now: number;
  /** UTC ISO 8601 `checkinOpensAt`. */
  opensAt: string;
  /** UTC ISO 8601 `checkinClosesAt`; null when unknown. */
  closesAt: string | null;
}

/**
 * Countdown to the check-in opening: "Sắp tới" beyond 3 days (info), the exact time left within 3
 * days (warning from the last day, info before), "Đang mở soát vé" while open (success). Nothing
 * once check-in has closed. The text carries the meaning; colour only backs it up.
 */
export function CheckinCountdownTag({ now, opensAt, closesAt }: CheckinCountdownTagProps) {
  const t = useTranslations("TicketDetail.entry.countdown");
  const remaining = new Date(opensAt).getTime() - now;

  let label: string;
  let tone: string;
  if (remaining <= 0) {
    if (closesAt && new Date(closesAt).getTime() <= now) return null;
    label = t("open");
    tone = "bg-success-surface text-success";
  } else if (remaining > UPCOMING_FROM_DAYS * DAY_MS) {
    label = t("upcoming");
    tone = "bg-neutral text-ink-muted";
  } else {
    const days = Math.floor(remaining / DAY_MS);
    const hours = Math.floor((remaining % DAY_MS) / HOUR_MS);
    const minutes = Math.floor((remaining % HOUR_MS) / MINUTE_MS);
    if (days > 0) label = hours > 0 ? t("daysHours", { days, hours }) : t("days", { days });
    else if (hours > 0) label = minutes > 0 ? t("hoursMinutes", { hours, minutes }) : t("hours", { hours });
    else label = minutes > 0 ? t("minutes", { minutes }) : t("lessThanMinute");
    tone = days > 0 ? "bg-info-surface text-info" : "bg-warning-surface text-warning";
  }

  return (
    <span className={cn("inline-flex shrink-0 items-center whitespace-nowrap rounded-sm px-[6px] py-xs text-label-sm", tone)}>
      {label}
    </span>
  );
}
