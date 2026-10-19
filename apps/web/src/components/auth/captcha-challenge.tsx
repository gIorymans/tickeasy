"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Checkbox } from "react-aria-components";
import { cn } from "@/lib/cn";
import { IS_CAPTCHA_AVAILABLE, solveMockCaptcha } from "@/services/captcha-service";

interface CaptchaChallengeProps {
  /** Token for the next attempt, or null when the challenge is not solved (or was reset). */
  onTokenChange: (token: string | null) => void;
  /** "Hoàn tất bước xác minh trước khi đăng nhập." after submitting without a token. */
  errorMessage?: string | null;
  isDisabled?: boolean;
}

/**
 * Security check shown on the sign-in form only after the gateway answered `AUTH_CAPTCHA_REQUIRED`
 * (NFR06). Remount it (new `key`) after each attempt: a token is good for one attempt only.
 * The provider is not chosen yet, so outside mock mode the block says the check is unavailable.
 */
export function CaptchaChallenge({ onTokenChange, errorMessage, isDisabled = false }: CaptchaChallengeProps) {
  const t = useTranslations("Auth.captcha");
  const [state, setState] = useState<"idle" | "verifying" | "verified">("idle");

  const solve = () => {
    setState("verifying");
    void solveMockCaptcha().then((token) => {
      setState("verified");
      onTokenChange(token);
    });
  };

  return (
    <fieldset className="flex flex-col gap-sm border border-border-strong p-lg">
      <legend className="px-xs text-label-md text-ink">{t("title")}</legend>
      {IS_CAPTCHA_AVAILABLE ? (
        <Checkbox
          name="captcha"
          isSelected={state === "verified"}
          isDisabled={isDisabled || state !== "idle"}
          onChange={(selected) => {
            if (selected) solve();
          }}
          className={({ isFocusVisible }) =>
            cn("flex min-h-tap-min cursor-pointer items-center gap-md rounded-sm", isFocusVisible && "ring-2 ring-info")
          }
        >
          {({ isSelected }) => (
            <>
              <span
                aria-hidden
                className={cn(
                  "inline-flex size-xl shrink-0 items-center justify-center rounded-sm border",
                  isSelected ? "border-ink bg-ink text-on-ink" : "border-border-strong bg-surface",
                )}
              >
                {isSelected && <Check size={16} strokeWidth={2.5} />}
              </span>
              <span className="text-body-md text-ink">{t("mockLabel")}</span>
            </>
          )}
        </Checkbox>
      ) : (
        <p className="text-body-sm text-ink">{t("unavailable")}</p>
      )}
      <p aria-live="polite" className="text-body-sm text-ink-subtle empty:hidden">
        {state === "verifying" ? t("verifying") : state === "verified" ? t("verified") : ""}
      </p>
      {errorMessage && <p role="alert" className="text-body-sm text-danger">{errorMessage}</p>}
    </fieldset>
  );
}
