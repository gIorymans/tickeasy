"use client";

import { useTranslations } from "next-intl";
import { useDynamicQr } from "@/hooks/use-dynamic-qr";
import { useWakeLock } from "@/hooks/use-wake-lock";
import { cn } from "@/lib/cn";
import { qrFrameIndex } from "@/lib/tickets/dynamic-qr";
import type { ActiveQrKey } from "@/lib/tickets/ticket-detail";
import { QrCodeImage } from "./qr-code-image";

// `qr-frame-step-1` to `-4`: the border colour changes every step so gate staff can tell a running
// code from a screenshot (DESIGN.md Colors).
const FRAME_STEP_CLASS = ["border-qr-step-1", "border-qr-step-2", "border-qr-step-3", "border-qr-step-4"] as const;

/** Side of the code itself, without the frame (DESIGN.md `qr-frame`: at least 280px on phones). */
const QR_SIZE_CLASS = "w-[280px] max-w-full aspect-square";

interface DynamicQrFrameProps {
  ticketId: string;
  qrKey: ActiveQrKey;
}

/**
 * `qr-frame`: the dynamic code, black on white, inside a 16px white margin and an 8px border whose
 * colour follows the step, then "Mã đổi sau 12 giây". The code changes at once, with no fade
 * (DESIGN.md Motion), and the screen is kept on while it shows.
 */
export function DynamicQrFrame({ ticketId, qrKey }: DynamicQrFrameProps) {
  const t = useTranslations("TicketDetail.qr");
  const qr = useDynamicQr(ticketId, qrKey);
  useWakeLock(!qr.isFailed);

  if (qr.isFailed) {
    return <p role="alert" className="w-full bg-danger-surface p-lg text-body-sm text-ink">{t("signFailed")}</p>;
  }

  const frameClass = FRAME_STEP_CLASS[qr.step === null ? 0 : qrFrameIndex(qr.step)];
  return (
    <div className="flex max-w-full flex-col items-center gap-md">
      <div className={cn("max-w-full border-8 bg-surface p-lg", frameClass)}>
        {qr.payload ? (
          <div className={QR_SIZE_CLASS}>
            <QrCodeImage payload={qr.payload} label={t("imageLabel")} />
          </div>
        ) : (
          <div role="status" className={cn(QR_SIZE_CLASS, "flex items-center justify-center bg-surface")}>
            <span className="text-body-sm text-ink-muted">{t("loading")}</span>
          </div>
        )}
      </div>
      {qr.secondsLeft !== null && (
        <p className="text-label-md text-ink tabular-nums">{t("changesIn", { seconds: qr.secondsLeft })}</p>
      )}
    </div>
  );
}
