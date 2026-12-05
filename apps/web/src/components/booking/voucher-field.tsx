"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useTranslations } from "next-intl";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { FieldShell } from "@/components/ui/form-field";
import type { VoucherFailure, VoucherState } from "@/hooks/use-checkout";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { cn } from "@/lib/cn";
import type { CheckoutPricing } from "@/types/checkout";

/** Longest code the field accepts (`vouchers.code` is a varchar(50)). */
const VOUCHER_CODE_MAX_LENGTH = 50;

/** Text of a refusal: what happened to this code and what the buyer can do. */
function useVoucherFailureText() {
  const t = useTranslations("Booking.voucher.errors");
  const apiMessage = useApiErrorMessage();
  const { describeDate, formatTime, formatPrice } = useEventFormatters();
  return (failure: VoucherFailure, code: string): string => {
    switch (failure.kind) {
      case "notStarted":
        return failure.validFrom
          ? t("notStarted", { code, time: formatTime(failure.validFrom), date: describeDate(failure.validFrom).shortDate })
          : t("notStartedNoDate", { code });
      case "expired":
        return failure.validUntil
          ? t("expired", { code, time: formatTime(failure.validUntil), date: describeDate(failure.validUntil).shortDate })
          : t("expiredNoDate", { code });
      case "minOrder":
        return failure.minOrderAmount === null
          ? t("minOrderNoAmount", { code })
          : t("minOrder", { code, amount: formatPrice(failure.minOrderAmount) });
      case "unknown":
        return apiMessage(failure.error) ?? t("unknown", { code });
      default:
        return t(failure.kind, { code });
    }
  };
}

interface VoucherFieldProps {
  applied: CheckoutPricing["voucher"];
  voucher: VoucherState;
}

/**
 * Voucher entry inside the order summary (DESIGN.md order summary). One voucher per order: a valid
 * code shows as `voucher-applied` with the code, the amount taken off and "Gỡ mã"; applying another
 * code replaces it (discount-promotion-business 3.2). Refusals name the reason and the next step.
 */
export function VoucherField({ applied, voucher }: VoucherFieldProps) {
  const t = useTranslations("Booking.voucher");
  const { formatPrice } = useEventFormatters();
  const failureText = useVoucherFailureText();
  const apiMessage = useApiErrorMessage();
  const [code, setCode] = useState("");
  const [isEmpty, setEmpty] = useState(false);

  const isBusy = voucher.isApplying || voucher.isRemoving;
  const error = isEmpty
    ? t("emptyCode")
    : voucher.failure && voucher.failedCode
      ? failureText(voucher.failure, voucher.failedCode)
      : null;

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = code.trim();
    if (trimmed === "") {
      setEmpty(true);
      return;
    }
    voucher.apply(trimmed);
    setCode(trimmed);
  };

  // A successful apply empties the field; the applied block shows the code instead.
  const [lastApplied, setLastApplied] = useState(applied?.code ?? null);
  if ((applied?.code ?? null) !== lastApplied) {
    setLastApplied(applied?.code ?? null);
    if (applied) setCode("");
  }

  return (
    <div className="flex flex-col gap-md">
      {applied && (
        <div className="flex items-center justify-between gap-md rounded-sm bg-success-surface p-md">
          <div className="flex min-w-0 flex-col">
            <p className="text-label-md text-success">{t("applied")}</p>
            <p className="flex flex-wrap items-baseline gap-x-sm">
              <span className="font-mono text-code-md break-all text-ink">{applied.code}</span>
              <span className="text-label-md text-success tabular-nums">
                {t("saving", { amount: formatPrice(applied.discount) })}
              </span>
            </p>
          </div>
          <Button
            variant="tertiary"
            onClick={voucher.remove}
            disabled={isBusy}
            aria-label={voucher.isRemoving ? undefined : t("removeLabel", { code: applied.code })}
            className="shrink-0"
          >
            {voucher.isRemoving ? t("removing") : t("remove")}
          </Button>
        </div>
      )}
      {voucher.removeFailed && (
        <p role="alert" className="text-body-sm text-danger">
          {apiMessage(voucher.removeError) ?? t("removeFailed")}
        </p>
      )}
      <form noValidate onSubmit={submit}>
        <FieldShell label={t("label")} helper={applied ? t("replaceHelper") : t("helper")} error={error}>
          {({ id, describedBy, isInvalid }) => (
            <div className="flex gap-sm">
              <input
                id={id}
                name="voucherCode"
                value={code}
                onChange={(event) => {
                  setCode(event.target.value.toUpperCase());
                  setEmpty(false);
                  voucher.dismissFailure();
                }}
                maxLength={VOUCHER_CODE_MAX_LENGTH}
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                disabled={isBusy}
                aria-invalid={isInvalid || undefined}
                aria-describedby={describedBy}
                className={cn(
                  "h-3xl w-full min-w-0 flex-1 rounded-sm border bg-surface px-md font-mono text-body-md text-ink outline-none focus:border-info focus:ring-1 focus:ring-info disabled:bg-neutral disabled:text-ink-muted",
                  isInvalid ? "border-danger" : "border-border-strong",
                )}
              />
              <Button type="submit" variant="secondary" disabled={isBusy} className="shrink-0 px-lg">
                {/* Both labels share one grid cell so the button keeps its width while applying;
                    the hidden one is left out of the accessible name. */}
                <span className="grid">
                  <span className={cn("col-start-1 row-start-1", voucher.isApplying && "invisible")}>{t("apply")}</span>
                  <span className={cn("col-start-1 row-start-1", !voucher.isApplying && "invisible")}>
                    {t("applying")}
                  </span>
                </span>
              </Button>
            </div>
          )}
        </FieldShell>
      </form>
      {/* Read once per outcome; the field error itself is not a live region. */}
      <p role="status" aria-live="polite" className="sr-only">
        {error ?? (applied ? t("appliedStatus", { code: applied.code, amount: formatPrice(applied.discount) }) : "")}
      </p>
    </div>
  );
}
