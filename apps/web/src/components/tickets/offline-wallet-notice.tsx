"use client";

import { WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { useTicketFormatters } from "@/hooks/use-ticket-formatters";

interface OfflineWalletNoticeProps {
  isOnline: boolean;
  /** Epoch milliseconds the shown copy was saved on the device; null while the list is live. */
  savedAt: number | null;
}

/**
 * Line telling the buyer the tickets come from this device: offline (DESIGN.md info line), or the
 * gateway could not be reached. Replaces the shared offline banner on ticket screens.
 */
export function OfflineWalletNotice({ isOnline, savedAt }: OfflineWalletNoticeProps) {
  const t = useTranslations("MyTickets.offline");
  const { timeAndDay } = useTicketFormatters();

  let message: string | null = null;
  if (savedAt !== null) message = t(isOnline ? "unreachable" : "wallet", timeAndDay(savedAt));
  else if (!isOnline) message = t("live");

  return (
    <div role="status" aria-live="polite">
      {message && (
        <p className="mt-lg flex items-start gap-sm bg-info-surface p-md text-body-sm text-ink">
          <WifiOff aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
          <span>{message}</span>
        </p>
      )}
    </div>
  );
}
