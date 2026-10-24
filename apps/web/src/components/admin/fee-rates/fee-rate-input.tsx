"use client";

import { useTranslations } from "next-intl";
import { ADMIN_CONTROL_HEIGHT_CLASS } from "@/components/admin/ui/admin-button-variants";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { FEE_RATE_MAX_BP, FEE_RATE_MIN_BP, type FeeRateFieldError } from "@/lib/admin/fee-rate";
import { cn } from "@/lib/cn";

interface FeeRateInputProps {
  id: string;
  /** Visible label; omit inside a table row where the column header names it. */
  label?: string;
  /** Read by assistive tech when there is no visible label. */
  ariaLabel?: string;
  value: string;
  error: FeeRateFieldError | undefined;
  disabled?: boolean;
  onChange: (value: string) => void;
}

/** Rate field with a "%" suffix and the valid range written under it (TASK 18.2). */
export function FeeRateInput({ id, label, ariaLabel, value, error, disabled = false, onChange }: FeeRateInputProps) {
  const t = useTranslations("AdminFeeRates");
  const { formatFeeRate } = useAdminFormatters();
  const range = { min: formatFeeRate(FEE_RATE_MIN_BP), max: formatFeeRate(FEE_RATE_MAX_BP) };
  return (
    <div className="flex min-w-0 flex-col gap-admin-xs">
      {label && (
        <label htmlFor={id} className="text-admin-label-md text-admin-ink-muted">
          {label}
        </label>
      )}
      <div className="flex w-36 items-stretch">
        <input
          id={id}
          inputMode="decimal"
          value={value}
          disabled={disabled}
          aria-label={label ? undefined : ariaLabel}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-help${error ? ` ${id}-error` : ""}`}
          onChange={(event) => onChange(event.target.value.replace(/[^\d.,]/g, ""))}
          className={cn(
            "w-full min-w-0 rounded-l-admin-sm border border-r-0 bg-admin-surface px-admin-md text-right text-admin-number-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info max-md:text-[16px]",
            ADMIN_CONTROL_HEIGHT_CLASS,
            error ? "border-admin-danger" : "border-admin-border-strong",
          )}
        />
        <span
          aria-hidden
          className={cn(
            "inline-flex items-center rounded-r-admin-sm border bg-admin-surface-sunken px-admin-sm text-admin-body-md text-admin-ink-muted",
            error ? "border-admin-danger" : "border-admin-border-strong",
          )}
        >
          {t("input.suffix")}
        </span>
      </div>
      <p id={`${id}-help`} className="text-admin-body-sm text-admin-ink-muted">
        {t("input.limits", range)}
      </p>
      {error && (
        <p id={`${id}-error`} className="text-admin-body-sm text-admin-danger">
          {t(`errors.${error}`, range)}
        </p>
      )}
    </div>
  );
}
