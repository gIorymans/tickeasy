"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { OTP_LENGTH } from "@/config/auth";
import { useOtpBoxes } from "@/hooks/use-otp-boxes";
import { useResendCountdown } from "@/hooks/use-resend-countdown";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";

export { OTP_LENGTH };

interface OtpInputProps {
  label: string;
  /** Digits typed so far, at most 6. */
  value: string;
  onChange: (value: string) => void;
  /** Called once all 6 digits are present, e.g. to verify right away. */
  onComplete?: (code: string) => void;
  /** Where the code was sent, e.g. "Mã đã gửi tới 090****123". */
  description?: string;
  /** What is wrong and how to fix it; the typed digits are kept. */
  errorMessage?: string | null;
  isDisabled?: boolean;
}

/**
 * Six-box verification code (`otp-input`, 48px boxes). Accepts typing, pasting the whole code
 * into any box, and the one-time-code autofill of iOS and Android on the first box.
 */
export function OtpInput({
  label,
  value,
  onChange,
  onComplete,
  description,
  errorMessage,
  isDisabled = false,
}: OtpInputProps) {
  const t = useTranslations("OrgOtp");
  const labelId = useId();
  const descriptionId = useId();
  const errorId = useId();
  const { digits, boxProps } = useOtpBoxes({ value, onChange, onComplete });

  const describedBy = [description && descriptionId, errorMessage && errorId].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col gap-sm">
      <p id={labelId} className="text-label-md text-ink">
        {label}
      </p>
      {description && (
        <p id={descriptionId} className="text-body-sm text-ink-subtle">
          {description}
        </p>
      )}
      <div role="group" aria-labelledby={labelId} className="flex gap-sm">
        {digits.map((_, index) => (
          <input
            key={index}
            {...boxProps(index)}
            aria-label={t("digit", { index: index + 1, length: OTP_LENGTH })}
            aria-invalid={errorMessage ? true : undefined}
            aria-describedby={describedBy || undefined}
            disabled={isDisabled}
            className={cn(
              "size-3xl rounded-sm border bg-surface text-center text-figure-md text-ink disabled:bg-neutral disabled:text-ink-muted",
              errorMessage ? "border-danger" : "border-border-strong",
            )}
          />
        ))}
      </div>
      {errorMessage && (
        <p id={errorId} role="alert" className="text-body-sm text-danger">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

interface ResendCodeButtonProps {
  /** Seconds to wait between two sends. */
  waitSeconds: number;
  /** Sends a new code; the countdown restarts when it resolves. */
  onResend: () => Promise<void>;
  isPending: boolean;
}

/** "Gửi lại mã sau 45 giây" as text, then a "Gửi lại mã" button once the wait is over. */
export function ResendCodeButton({ waitSeconds, onResend, isPending }: ResendCodeButtonProps) {
  const t = useTranslations("OrgOtp");
  const { secondsLeft, restart } = useResendCountdown(waitSeconds);

  if (secondsLeft > 0) {
    return <p className="text-body-sm text-ink-subtle tabular-nums">{t("resendIn", { seconds: secondsLeft })}</p>;
  }
  return (
    <Button
      variant="tertiary"
      disabled={isPending}
      onClick={() => {
        void onResend().then(restart);
      }}
      className="self-start px-0"
    >
      {isPending ? t("resending") : t("resend")}
    </Button>
  );
}
