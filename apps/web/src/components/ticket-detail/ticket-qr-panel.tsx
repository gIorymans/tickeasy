"use client";

import { WifiOff } from "lucide-react";
import { useTranslations } from "next-intl";
import { TicketStatusTag } from "@/components/tickets/ticket-status-tag";
import { Button } from "@/components/ui/button";
import type { QrPanelView } from "@/hooks/use-ticket-detail";
import { useTicketFormatters } from "@/hooks/use-ticket-formatters";
import { cn } from "@/lib/cn";
import { formatDisplayCode } from "@/lib/format/display-code";
import { qrStateTag, type TicketQrState } from "@/lib/tickets/ticket-detail";
import { DynamicQrFrame } from "./dynamic-qr-frame";
import { TicketEventThumbnail } from "./ticket-event-thumbnail";

/**
 * The stub keeps almost no side padding on phones so the 328px frame fits a 375px screen; text
 * blocks around the code get their own inset.
 */
const TEXT_INSET = "w-full px-md md:px-0";

/** Title and explanation of a state shown instead of the code. */
function useReplacementCopy(state: Exclude<TicketQrState, { kind: "active" }>): { title: string; body: string } {
  const t = useTranslations("TicketDetail.qr");
  const { timeAndDay } = useTicketFormatters();
  switch (state.kind) {
    case "locked":
      return { title: t("lockedTitle", timeAndDay(state.availableAt)), body: t("lockedBody") };
    case "used":
      return {
        title: state.checkedInAt ? t("usedTitle", timeAndDay(state.checkedInAt)) : t("usedTitleNoTime"),
        body: t("usedBody"),
      };
    case "expired":
      return { title: t("expiredTitle"), body: t("expiredBody") };
    case "voided":
      return { title: t(state.isRefunded ? "refundedTitle" : "cancelledTitle"), body: t("voidedBody") };
    case "missingKey":
      return { title: t("missingKeyTitle"), body: t("missingKeyBody") };
  }
}

/**
 * A state shown in place of the code: a clear block of text with its status tag (DESIGN.md Khung QR
 * động). Missing the key offline is a state of the device, so it reads as `info`.
 */
function QrReplacement({ state }: { state: Exclude<TicketQrState, { kind: "active" }> }) {
  const { title, body } = useReplacementCopy(state);
  const tag = qrStateTag(state);

  return (
    <div
      className={
        state.kind === "missingKey"
          ? "flex w-full flex-col items-start gap-sm bg-info-surface p-lg"
          : // Outlined, not filled: a `neutral` fill would swallow the used/expired tag, which shares it.
            "flex w-full flex-col items-start gap-sm border border-border bg-surface p-lg"
      }
    >
      {tag && <TicketStatusTag status={tag} />}
      <p className="text-headline-sm break-words text-ink">{title}</p>
      <p className="text-body-sm text-ink-muted">{body}</p>
    </div>
  );
}

/** Ticket id in `code-md`, the string staff type when they look a ticket up by hand. */
function TicketCode({ ticketId }: { ticketId: string }) {
  const t = useTranslations("TicketDetail.qr");
  return (
    <p className={cn(TEXT_INSET, "flex flex-col items-center gap-xs text-center")}>
      <span className="text-label-sm text-ink-subtle">{t("ticketCode")}</span>
      <span className="font-mono text-code-md break-all text-ink">{formatDisplayCode("ticket", ticketId)}</span>
    </p>
  );
}

function QrPlaceholder() {
  const t = useTranslations("TicketDetail.qr");
  return (
    <div role="status" className="flex aspect-square w-[328px] max-w-full items-center justify-center bg-neutral">
      <span className="text-body-sm text-ink-muted">{t("loading")}</span>
    </div>
  );
}

interface TicketQrPanelProps {
  ticketId: string;
  eventSlug: string | null;
  view: QrPanelView;
}

/**
 * Stub of the ticket: the dynamic QR code, or the state shown instead, then the ticket code. While
 * the code comes from this device, an `info` line says it still works.
 */
export function TicketQrPanel({ ticketId, eventSlug, view }: TicketQrPanelProps) {
  const t = useTranslations("TicketDetail.qr");

  let content;
  if (view.kind === "loading") content = <QrPlaceholder />;
  else if (view.kind === "error") {
    content = (
      <div className={TEXT_INSET}>
        <div role="alert" className="flex flex-col items-start gap-md bg-danger-surface p-lg">
          <p className="text-body-sm text-ink">{t("error")}</p>
          <Button variant="secondary" size="compact" onClick={view.retry}>
            {t("retry")}
          </Button>
        </div>
      </div>
    );
  } else if (view.state.kind === "active") {
    content = <DynamicQrFrame ticketId={ticketId} qrKey={view.state.key} />;
  } else {
    content = (
      <div className={TEXT_INSET}>
        <QrReplacement state={view.state} />
      </div>
    );
  }

  let walletLine: string | null = null;
  if (view.kind === "state" && view.source !== "live" && view.state.kind !== "missingKey") {
    const isActive = view.state.kind === "active";
    if (view.source === "offline") walletLine = t(isActive ? "offline" : "offlineState");
    else walletLine = t(isActive ? "unreachable" : "unreachableState");
  }
  return (
    <section aria-label={t("label")} className="flex w-full flex-col items-center gap-lg">
      <div className={TEXT_INSET}>
        <TicketEventThumbnail slug={eventSlug} />
      </div>
      {content}
      {/* Kept mounted so the line is announced when the connection drops; below the code so the
          code does not move. */}
      <div role="status" aria-live="polite" className={cn(TEXT_INSET, "empty:hidden")}>
        {walletLine && (
          <p className="flex items-start gap-sm bg-info-surface p-md text-body-sm text-ink">
            <WifiOff aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
            <span>{walletLine}</span>
          </p>
        )}
      </div>
      <TicketCode ticketId={ticketId} />
    </section>
  );
}
