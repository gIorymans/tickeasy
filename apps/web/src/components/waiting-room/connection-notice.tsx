import { Wifi, WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import type { WaitingRoomConnection } from "@/hooks/use-waiting-room";

/**
 * Connection state above the position: reconnecting while polls fail or the browser is offline,
 * then a short confirmation once updates resume. Announced by the screen's live region.
 */
export function ConnectionNotice({ connection }: { connection: WaitingRoomConnection }) {
  const t = useTranslations("WaitingRoom");
  if (connection === "online") return null;

  if (connection === "reconnected") {
    return (
      <div className="flex items-start gap-sm bg-info-surface p-lg text-ink">
        <Wifi aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
        <p className="text-body-sm">{t("reconnected")}</p>
      </div>
    );
  }

  return (
    <div className="flex items-start gap-sm bg-info-surface p-lg text-ink">
      <WifiOff aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
      <div className="flex flex-col gap-xs">
        <p className="text-label-md">{t("reconnecting.title")}</p>
        <p className="text-body-sm">{t("reconnecting.body")}</p>
      </div>
    </div>
  );
}
