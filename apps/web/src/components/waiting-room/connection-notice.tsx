import { PauseCircle, Wifi, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import type { WaitingRoomConnection } from "@/hooks/use-waiting-room";

const PILL_STYLES: Record<WaitingRoomConnection, { dot: string; key: "stable" | "reconnecting" | "restored" }> = {
  online: { dot: "bg-emerald-500 motion-safe:animate-pulse", key: "stable" },
  reconnecting: { dot: "bg-amber-500 motion-safe:animate-pulse", key: "reconnecting" },
  reconnected: { dot: "bg-emerald-500", key: "restored" },
};

/** Small status pill above the card telling whether updates are arriving. */
export function ConnectionPill({ connection }: { connection: WaitingRoomConnection }) {
  const t = useTranslations("WaitingRoom.connection");
  const style = PILL_STYLES[connection];
  return (
    <div className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-sm">
      <span aria-hidden className={`size-2 shrink-0 rounded-full ${style.dot}`} />
      <span>{t(style.key)}</span>
    </div>
  );
}

/**
 * Shown above the position while the event's sales are paused: the place is kept and the queue
 * moves again once sales resume (booking-reservation-business.md 4.8).
 */
export function SalesPausedNotice() {
  const t = useTranslations("WaitingRoom.paused");
  return (
    <div className="mb-6 flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50 p-4 text-amber-900">
      <PauseCircle aria-hidden size={18} strokeWidth={1.75} className="shrink-0" />
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold">{t("title")}</p>
        <p className="text-sm">{t("body")}</p>
      </div>
    </div>
  );
}

/**
 * Explanation shown in the card while the connection is down, then a short confirmation once
 * updates resume. Announced by the screen's live region.
 */
export function ConnectionNotice({ connection }: { connection: WaitingRoomConnection }) {
  const t = useTranslations("WaitingRoom");
  if (connection === "online") return null;

  if (connection === "reconnected") {
    return (
      <div className="mb-6 flex items-start gap-2 rounded-xl border border-emerald-100 bg-emerald-50 p-4 text-emerald-800">
        <Wifi aria-hidden size={18} strokeWidth={1.75} className="shrink-0" />
        <p className="text-sm">{t("reconnected")}</p>
      </div>
    );
  }

  return (
    <div className="mb-6 flex items-start gap-2 rounded-xl border border-amber-100 bg-amber-50 p-4 text-amber-900">
      <WifiOff aria-hidden size={18} strokeWidth={1.75} className="shrink-0" />
      <div className="flex flex-col gap-1">
        <p className="text-sm font-semibold">{t("reconnecting.title")}</p>
        <p className="text-sm">{t("reconnecting.body")}</p>
      </div>
    </div>
  );
}
