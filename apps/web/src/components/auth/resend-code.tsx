"use client";

import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useResendCountdown } from "@/hooks/use-resend-countdown";

interface ResendCodeProps {
  /** Wait the gateway asked for since the last code was sent. Remount (new `key`) after each send. */
  waitSeconds: number;
  onResend: () => void;
  isPending: boolean;
}

/** "Gửi lại mã sau 45 giây" while waiting, then the "Gửi lại mã" button. */
export function ResendCode({ waitSeconds, onResend, isPending }: ResendCodeProps) {
  const t = useTranslations("Auth.otp");
  const { secondsLeft } = useResendCountdown(waitSeconds);

  if (secondsLeft > 0) {
    return (
      <p className="flex min-h-tap-min items-center text-body-sm text-ink-subtle tabular-nums">
        {t("resendIn", { seconds: secondsLeft })}
      </p>
    );
  }
  return (
    <Button variant="tertiary" disabled={isPending} onClick={onResend} className="self-start px-0">
      {isPending ? t("resending") : t("resend")}
    </Button>
  );
}
