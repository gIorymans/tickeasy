"use client";

import { useTranslations } from "next-intl";
import { useId } from "react";
import { OTP_LENGTH } from "@/config/auth";
import { useOtpBoxes } from "@/hooks/use-otp-boxes";
import { cn } from "@/lib/cn";

interface EmailOtpFieldProps {
  label: string;
  /** Digits typed so far. */
  value: string;
  onChange: (value: string) => void;
  /** Called once every digit is present, e.g. to verify right away. */
  onComplete?: (code: string) => void;
  /** What is wrong and how to fix it; the typed digits are kept. */
  errorMessage?: string | null;
  /** The code cannot be used any more (expired, too many attempts) until a new one is sent. */
  isDisabled?: boolean;
  /** The code is being checked: typing is blocked but focus stays in the boxes. */
  isReadOnly?: boolean;
}

/**
 * Email verification code, one 48px box per digit (DESIGN.md `input-field`). Typing, pasting the
 * whole code into any box and the one-time-code autofill all fill the boxes. The boxes share the
 * row width, so six of them fit the 375px screen.
 */
export function EmailOtpField({
  label,
  value,
  onChange,
  onComplete,
  errorMessage,
  isDisabled = false,
  isReadOnly = false,
}: EmailOtpFieldProps) {
  const t = useTranslations("Auth.otp");
  const labelId = useId();
  const errorId = useId();
  const { digits, boxProps } = useOtpBoxes({ value, onChange, onComplete });

  return (
    <div className="flex flex-col gap-xs">
      <p id={labelId} className="text-label-md text-ink">
        {label}
      </p>
      <div role="group" aria-labelledby={labelId} className="flex gap-sm">
        {digits.map((_, index) => (
          <input
            key={index}
            {...boxProps(index)}
            aria-label={t("digit", { index: index + 1, length: OTP_LENGTH })}
            aria-invalid={errorMessage ? true : undefined}
            aria-describedby={errorMessage ? errorId : undefined}
            disabled={isDisabled}
            readOnly={isReadOnly}
            className={cn(
              "h-3xl w-full min-w-0 max-w-3xl flex-1 rounded-sm border bg-surface text-center text-headline-md tabular-nums text-ink outline-none focus:border-info focus:ring-1 focus:ring-info disabled:bg-neutral disabled:text-ink-muted",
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
