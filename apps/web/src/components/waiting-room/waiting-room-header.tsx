import { useTranslations } from "next-intl";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import type { WaitingRoomEntry } from "@/types/waiting-room";

/** Event name and the session the buyer is queueing for. */
export function WaitingRoomHeader({ entry }: { entry: WaitingRoomEntry }) {
  const t = useTranslations("WaitingRoom");
  const { formatDateTime } = useEventFormatters();

  return (
    <header className="flex flex-col gap-sm">
      <p className="text-label-md text-ink-muted">{t("eyebrow")}</p>
      <h1 className="text-headline-md break-words text-ink">{entry.event.name}</h1>
      <p className="flex flex-wrap items-baseline gap-x-sm gap-y-xs">
        <span className="text-body-sm text-ink-subtle">{t("sessionLabel")}</span>
        <span className="text-stub-meta text-ink">{formatDateTime(entry.session.startsAt)}</span>
      </p>
    </header>
  );
}
