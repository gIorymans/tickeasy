"use client";

import { useTranslations } from "next-intl";
import { ADMIN_CONTROL_HEIGHT_CLASS } from "@/components/admin/ui/admin-button-variants";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import type { SystemParameterError, SystemParameterField } from "@/lib/admin/system-parameters";
import { cn } from "@/lib/cn";
import { useParameterFormat } from "./use-parameter-format";

interface ParameterInputProps {
  field: SystemParameterField;
  label: string;
  /** What the value does; may name the current figures. */
  help: string;
  value: string;
  error: SystemParameterError | undefined;
  /** Message for a cross-field error, already filled in. */
  crossErrorMessage?: string;
  changed: boolean;
  disabled: boolean;
  onChange: (value: string) => void;
  onBlur: () => void;
}

/**
 * Number field with its unit: "D+" before working days after D, the unit after ("ngày", "%",
 * "₫"), the valid range under it, then what the value does, then the error saying how to fix it.
 */
export function ParameterInput({ field, label, help, value, error, crossErrorMessage, changed, disabled, onChange, onBlur }: ParameterInputProps) {
  const t = useTranslations("AdminSystemParameters");
  const formatValue = useParameterFormat();
  const id = `parameter-${field.key}`;
  const range = { min: formatValue(field, field.min), max: formatValue(field, field.max) };
  const errorMessage = !error
    ? null
    : error.code === "invalid"
      ? t(field.unit === "basisPoints" ? "errors.invalidBasisPoints" : field.unit === "money" ? "errors.invalidMoney" : "errors.invalid")
      : error.code === "outOfRange"
        ? t("errors.outOfRange", range)
        : error.code === "required"
          ? t("errors.required")
          : (crossErrorMessage ?? null);
  const unit = t(`units.${field.unit}`);
  const borderClass = error ? "border-admin-danger" : "border-admin-border-strong";

  return (
    <div className="flex min-w-0 flex-col gap-admin-xs">
      <label htmlFor={id} className="flex items-center gap-admin-sm text-admin-label-md text-admin-ink">
        {label}
        {changed && <AdminStatusTag tone="warning" label={t("changed")} />}
      </label>
      <div className="flex w-full max-w-[16rem] items-stretch">
        {field.afterD && (
          <span aria-hidden className={cn("inline-flex items-center rounded-l-admin-sm border border-r-0 bg-admin-surface-sunken px-admin-sm text-admin-body-md text-admin-ink-muted", borderClass)}>
            {t("units.afterD")}
          </span>
        )}
        <input
          id={id}
          inputMode={field.unit === "basisPoints" ? "decimal" : "numeric"}
          value={value}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={`${id}-limits ${id}-help${errorMessage ? ` ${id}-error` : ""}`}
          onChange={(event) => onChange(event.target.value.replace(field.unit === "basisPoints" ? /[^\d.,]/g : /[^\d.]/g, ""))}
          onBlur={onBlur}
          className={cn(
            "w-full min-w-0 border border-r-0 bg-admin-surface px-admin-md text-right text-admin-number-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info max-md:text-[16px]",
            field.afterD ? "rounded-none" : "rounded-l-admin-sm",
            ADMIN_CONTROL_HEIGHT_CLASS,
            borderClass,
          )}
        />
        <span aria-hidden className={cn("inline-flex shrink-0 items-center rounded-r-admin-sm border bg-admin-surface-sunken px-admin-sm text-admin-body-md text-admin-ink-muted", borderClass)}>
          {unit}
        </span>
      </div>
      <p id={`${id}-limits`} className="text-admin-body-sm text-admin-ink-muted">
        {(field.unit === "days" || field.unit === "businessDays") && !field.afterD
          ? t("limitsWithUnit", { min: field.min, max: field.max, unit })
          : t("limits", range)}
      </p>
      <p id={`${id}-help`} className="text-admin-body-sm text-admin-ink-muted">
        {help}
      </p>
      {errorMessage && (
        <p id={`${id}-error`} className="text-admin-body-sm text-admin-danger">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
