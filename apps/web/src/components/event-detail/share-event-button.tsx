"use client";

import { Share2 } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useShareLink } from "@/hooks/use-share-link";

/** "Chia sẻ": system share sheet or copy link, with the result announced next to the button. */
export function ShareEventButton({ title }: { title: string }) {
  const t = useTranslations("EventDetail");
  const { status, share } = useShareLink(title);

  return (
    <div className="flex flex-wrap items-center gap-x-sm">
      <Button variant="tertiary" onClick={share}>
        <Share2 aria-hidden size={20} strokeWidth={1.75} />
        {t("share")}
      </Button>
      <p role="status" className="text-body-sm text-ink-muted">
        {status === "copied" && t("shareCopied")}
        {status === "failed" && t("shareFailed")}
      </p>
    </div>
  );
}
