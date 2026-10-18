"use client";

import { useTranslations } from "next-intl";
import { useId, useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import { useResendCountdown } from "@/hooks/use-resend-countdown";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";

export const OTP_LENGTH = 6;

function onlyDigits(value: string): string {
  return value.replace(/\D/g, "");
}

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
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: OTP_LENGTH }, (_, index) => value[index] ?? "");

  const focusBox = (index: number) => {
    inputs.current[Math.min(Math.max(index, 0), OTP_LENGTH - 1)]?.focus();
  };

  /**
   * Writes digits from box `index`, as when typing, pasting or autofilling. The value is always a
   * contiguous prefix, so writing past the first empty box starts at that box.
   */
  const fillFrom = (index: number, incoming: string) => {
    const typed = onlyDigits(incoming);
    if (!typed) return;
    const start = Math.min(index, value.length);
    const code = (value.slice(0, start) + typed + value.slice(start + typed.length)).slice(
      0,
      OTP_LENGTH,
    );
    onChange(code);
    focusBox(start + typed.length);
    if (code.length === OTP_LENGTH) onComplete?.(code);
  };

  /** Clearing a box also clears the boxes after it, keeping the value contiguous. */
  const clearFrom = (index: number) => onChange(value.slice(0, index));

  const handleKeyDown = (index: number, event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Backspace" && !digits[index] && index > 0) {
      event.preventDefault();
      clearFrom(index - 1);
      focusBox(index - 1);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      focusBox(index - 1);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      focusBox(index + 1);
    }
  };

  const handlePaste = (index: number, event: ClipboardEvent<HTMLInputElement>) => {
    event.preventDefault();
    const pasted = onlyDigits(event.clipboardData.getData("text"));
    // A full code always fills from the first box, wherever it was pasted.
    fillFrom(pasted.length >= OTP_LENGTH ? 0 : index, pasted);
  };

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
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(element) => {
              inputs.current[index] = element;
            }}
            type="text"
            inputMode="numeric"
            pattern="[0-9]*"
            autoComplete={index === 0 ? "one-time-code" : "off"}
            aria-label={t("digit", { index: index + 1, length: OTP_LENGTH })}
            aria-invalid={errorMessage ? true : undefined}
            aria-describedby={describedBy || undefined}
            disabled={isDisabled}
            value={digit}
            onChange={(event) => {
              // Focus selects the box, so a key press replaces its digit; autofill brings all 6.
              if (event.target.value === "") clearFrom(index);
              else fillFrom(index, event.target.value);
            }}
            onKeyDown={(event) => handleKeyDown(index, event)}
            onPaste={(event) => handlePaste(index, event)}
            onFocus={(event) => event.target.select()}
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
