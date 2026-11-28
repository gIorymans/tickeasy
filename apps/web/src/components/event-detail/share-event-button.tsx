"use client";

import { Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { useEventPurchase } from "./event-purchase-context";
import { ShareEventDialog } from "./share-event-dialog";

interface ShareEventButtonProps {
  title: string;
  bannerUrl: string | null;
  /** "Sân khấu · Thành phố". */
  venueLine: string;
  /** Session the card describes when none is picked: the nearest one. */
  headlineStartsAt: string | null;
  /** False when the event shows no price (ended). */
  showPrice: boolean;
}

/**
 * "Chia sẻ": opens the share dialog. The card in it describes the session the buyer picked, or the
 * nearest one, and the link can carry that pick.
 */
export function ShareEventButton({ title, bannerUrl, venueLine, headlineStartsAt, showPrice }: ShareEventButtonProps) {
  const t = useTranslations("EventDetail");
  const tEvents = useTranslations("Events");
  const { formatDateTime, formatPrice } = useEventFormatters();
  const { sessions, selectedSessionId, fromPrice } = useEventPurchase();
  const [isOpen, setOpen] = useState(false);

  const picked = sessions.find((session) => session.id === selectedSessionId) ?? null;
  const startsAt = picked?.startsAt ?? headlineStartsAt;
  const detailLine = [startsAt ? formatDateTime(startsAt) : null, venueLine].filter(Boolean).join(" · ");

  return (
    <>
      <Button variant="tertiary" onClick={() => setOpen(true)}>
        <Share2 aria-hidden size={20} strokeWidth={1.75} />
        {t("share")}
      </Button>
      <ShareEventDialog
        isOpen={isOpen}
        onClose={() => setOpen(false)}
        title={title}
        bannerUrl={bannerUrl}
        detailLine={detailLine}
        priceLine={showPrice ? tEvents("priceFrom", { price: formatPrice(fromPrice) }) : null}
      />
    </>
  );
}
