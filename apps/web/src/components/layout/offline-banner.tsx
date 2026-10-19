"use client";

import { WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { isWaitingRoomPath, matchesPathPrefix, OFFLINE_CAPABLE_PATH_PREFIXES } from "@/config/routes";
import { useOnlineStatus } from "@/hooks/use-online-status";
import { usePathname } from "@/i18n/navigation";
import { Container } from "./container";

/**
 * Strip shown while the browser is offline. Ticket screens skip it because they
 * show their own offline message and keep working from the offline wallet; the waiting room
 * skips it because it reports its own reconnecting state.
 */
export function OfflineBanner() {
  const t = useTranslations("Offline");
  const isOnline = useOnlineStatus();
  const pathname = usePathname();

  const hasOwnOfflineNotice =
    isWaitingRoomPath(pathname) ||
    OFFLINE_CAPABLE_PATH_PREFIXES.some((prefix) => matchesPathPrefix(pathname, prefix));

  return (
    <div role="status" aria-live="polite">
      {!isOnline && !hasOwnOfflineNotice && (
        <div className="bg-info-surface py-sm text-body-sm text-ink">
          <Container className="flex items-center gap-sm">
            <WifiOff aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
            <p>{t("banner")}</p>
          </Container>
        </div>
      )}
    </div>
  );
}
