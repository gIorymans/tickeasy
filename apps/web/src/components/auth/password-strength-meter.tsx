"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { ratePasswordStrength, type PasswordStrength } from "@/lib/auth/password-strength";

const LEVELS: Record<PasswordStrength, { filled: number; barClass: string }> = {
  weak: { filled: 1, barClass: "bg-danger" },
  fair: { filled: 2, barClass: "bg-warning" },
  strong: { filled: 3, barClass: "bg-success" },
};

const SEGMENTS = [0, 1, 2];

/**
 * Advisory strength of a new password: three bars plus the level in words, so it does not rely on
 * colour. Hidden until the first character is typed.
 */
export function PasswordStrengthMeter({ password }: { password: string }) {
  const t = useTranslations("Auth.strength");
  if (!password) return null;
  const strength = ratePasswordStrength(password);
  const { filled, barClass } = LEVELS[strength];

  return (
    <div className="flex flex-col gap-xs">
      <div aria-hidden className="flex gap-xs">
        {SEGMENTS.map((index) => (
          <span key={index} className={cn("h-xs flex-1 rounded-sm", index < filled ? barClass : "bg-border")} />
        ))}
      </div>
      <p aria-live="polite" className="text-body-sm text-ink-muted">
        {t("label")} <span className="font-semibold text-ink">{t(strength)}</span>
      </p>
    </div>
  );
}
