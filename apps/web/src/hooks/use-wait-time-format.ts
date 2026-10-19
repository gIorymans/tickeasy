import { useTranslations } from "next-intl";

const MINUTES_PER_HOUR = 60;

/**
 * Formats the estimated wait of the virtual waiting room, rounded up to whole minutes:
 * "Dưới 1 phút", "Khoảng 5 phút", "Khoảng 1 giờ 20 phút".
 * @returns formatter taking seconds, or null while the gateway has no estimate
 */
export function useWaitTimeFormat(): (seconds: number | null) => string {
  const t = useTranslations("WaitingRoom.eta");

  return (seconds) => {
    if (seconds === null) return t("unknown");
    if (seconds < 60) return t("lessThanMinute");
    const totalMinutes = Math.ceil(seconds / 60);
    if (totalMinutes < MINUTES_PER_HOUR) return t("minutes", { minutes: totalMinutes });
    const hours = Math.floor(totalMinutes / MINUTES_PER_HOUR);
    const minutes = totalMinutes % MINUTES_PER_HOUR;
    return minutes === 0 ? t("hoursOnly", { hours }) : t("hours", { hours, minutes });
  };
}
