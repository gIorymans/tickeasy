"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { ButtonLink } from "@/components/ui/button-link";
import { ticketDetailPath } from "@/config/routes";
import type { CancellationBlockedReason } from "@/types/ticket";

interface CancellationBlockedProps {
  ticketId: string;
  reason: CancellationBlockedReason | null;
  /** The gateway refused a request just sent, rather than the quote saying so up front. */
  wasRejected?: boolean;
}

/**
 * Why no request can be sent (policy "Không hoàn", past the last tier, a ticket scanned): the reason
 * in one sentence and the way back to the ticket. There is no disabled request button.
 */
export function CancellationBlocked({ ticketId, reason, wasRejected = false }: CancellationBlockedProps) {
  const t = useTranslations("CancelTicket");
  const headingRef = useRef<HTMLHeadingElement>(null);

  // The dialog that held focus closed with the refusal: continue from the reason.
  useEffect(() => {
    if (wasRejected) headingRef.current?.focus();
  }, [wasRejected]);

  return (
    <section
      aria-labelledby="cancel-blocked-heading"
      role={wasRejected ? "alert" : undefined}
      className="-mx-margin-mobile flex flex-col items-start gap-md bg-surface p-lg md:mx-0 md:p-xl"
    >
      <h2 id="cancel-blocked-heading" ref={headingRef} tabIndex={-1} className="text-headline-sm text-ink outline-none">
        {t(wasRejected ? "blocked.rejected" : "blocked.heading")}
      </h2>
      <p className="max-w-reading-max text-body-md text-ink">{t(`blocked.${reason ?? "unknown"}`)}</p>
      <ButtonLink href={ticketDetailPath(ticketId)} variant="secondary">
        {t("back")}
      </ButtonLink>
    </section>
  );
}
