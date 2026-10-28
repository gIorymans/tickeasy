import { useFormatter, useTranslations } from "next-intl";
import { EventPoster } from "@/components/events/event-poster";
import { EVENT_TIME_ZONE } from "@/lib/format/event-date";
import type { WaitingRoomEvent } from "@/types/waiting-room";

/** Poster, category, name and sale opening time of the event the buyer is queueing for. */
export function WaitingRoomHeader({ event }: { event: WaitingRoomEvent }) {
  const t = useTranslations("WaitingRoom");
  const format = useFormatter();
  const saleStart = new Date(event.saleStartAt);
  const saleTime = format.dateTime(saleStart, { hour: "2-digit", minute: "2-digit", timeZone: EVENT_TIME_ZONE });
  const saleDate = format.dateTime(saleStart, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: EVENT_TIME_ZONE,
  });

  return (
    <header className="mb-6 flex items-center gap-4 border-b border-slate-100 pb-6">
      <EventPoster
        bannerUrl={event.bannerUrl}
        categoryName={event.categoryName}
        sizes="64px"
        isAboveFold
        className="aspect-square size-16 shrink-0 rounded-xl border border-slate-200 bg-slate-100"
      />
      <div className="min-w-0">
        <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-bold tracking-wider text-indigo-600 uppercase">
          {event.categoryName}
        </span>
        <h1 className="mt-1 line-clamp-2 text-lg font-bold break-words text-slate-900">{event.name}</h1>
        <p className="mt-0.5 text-xs text-slate-500">
          {t("saleOpensAt", { time: saleTime, date: saleDate })}
        </p>
      </div>
    </header>
  );
}
