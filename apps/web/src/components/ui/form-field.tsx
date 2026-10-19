"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type InputHTMLAttributes, type ReactNode, type Ref, type TextareaHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

interface FieldShellProps {
  label: string;
  /** Appends "(không bắt buộc)" to the label instead of marking required fields with stars. */
  optionalText?: string;
  /** Shown right after the label, e.g. the "Cần duyệt lại" flag. */
  labelAddon?: ReactNode;
  /** Shown between the label and the control, e.g. what an admin asked to correct. */
  notice?: ReactNode;
  /** Constraint or hint (`input-helper`), shown before the user submits. */
  helper?: ReactNode;
  /** What is wrong and how to fix it (`input-helper-error`). */
  error?: string | null;
  children: (control: { id: string; describedBy: string | undefined; isInvalid: boolean }) => ReactNode;
  className?: string;
}

/** Label above, then optional notice, the control, helper and error (DESIGN.md `input-field`). */
export function FieldShell({
  label,
  optionalText,
  labelAddon,
  notice,
  helper,
  error,
  children,
  className,
}: FieldShellProps) {
  const id = useId();
  const helperId = `${id}-helper`;
  const errorId = `${id}-error`;
  const describedBy = [helper && helperId, error && errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className={cn("flex flex-col gap-xs", className)}>
      <div className="flex flex-wrap items-center gap-sm">
        <label htmlFor={id} className="text-label-md text-ink">
          {label}
          {optionalText && <span className="font-normal text-ink-subtle"> {optionalText}</span>}
        </label>
        {labelAddon}
      </div>
      {notice}
      {children({ id, describedBy, isInvalid: Boolean(error) })}
      {helper && (
        <p id={helperId} className="text-body-sm text-ink-subtle">
          {helper}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-body-sm text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

const CONTROL_CLASS =
  "w-full rounded-sm border bg-surface px-md text-body-md text-ink outline-none placeholder:text-ink-subtle focus:border-info focus:ring-1 focus:ring-info disabled:bg-neutral disabled:text-ink-muted";

type ShellProps = Omit<FieldShellProps, "children" | "className">;

type TextFieldProps = ShellProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "id"> & {
    /** `regular` 48px (buyer forms), `compact` 44px (organization workspace). */
    size?: "regular" | "compact";
    /** Text or unit at the end of the field, e.g. "₫". */
    suffix?: string;
    /** Classes of the wrapper (label, field, helper). */
    className?: string;
    /** Classes of the input itself, e.g. `font-mono` for codes. */
    inputClassName?: string;
    ref?: Ref<HTMLInputElement>;
  };

/** Single-line text input with a visible label. Spread `register()` from react-hook-form into it. */
export function TextField({
  label,
  optionalText,
  labelAddon,
  notice,
  helper,
  error,
  size = "regular",
  suffix,
  className,
  inputClassName,
  ...inputProps
}: TextFieldProps) {
  return (
    <FieldShell {...{ label, optionalText, labelAddon, notice, helper, error, className }}>
      {({ id, describedBy, isInvalid }) => (
        <div className="relative">
          <input
            id={id}
            aria-invalid={isInvalid || undefined}
            aria-describedby={describedBy}
            className={cn(
              CONTROL_CLASS,
              size === "regular" ? "h-3xl" : "h-tap-min",
              isInvalid ? "border-danger" : "border-border-strong",
              suffix && "pr-2xl",
              inputClassName,
            )}
            {...inputProps}
          />
          {suffix && (
            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-md flex items-center text-body-md text-ink-subtle">
              {suffix}
            </span>
          )}
        </div>
      )}
    </FieldShell>
  );
}

type TextAreaFieldProps = ShellProps &
  Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "id"> & {
    className?: string;
    ref?: Ref<HTMLTextAreaElement>;
  };

/** Multi-line text input with a visible label. */
export function TextAreaField({
  label,
  optionalText,
  labelAddon,
  notice,
  helper,
  error,
  className,
  rows = 4,
  ...textareaProps
}: TextAreaFieldProps) {
  return (
    <FieldShell {...{ label, optionalText, labelAddon, notice, helper, error, className }}>
      {({ id, describedBy, isInvalid }) => (
        <textarea
          id={id}
          rows={rows}
          aria-invalid={isInvalid || undefined}
          aria-describedby={describedBy}
          className={cn(CONTROL_CLASS, "py-sm", isInvalid ? "border-danger" : "border-border-strong")}
          {...textareaProps}
        />
      )}
    </FieldShell>
  );
}

type PasswordFieldProps = ShellProps &
  Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "id" | "type"> & {
    /** Accessible names of the visibility toggle, e.g. "Hiện mật khẩu" / "Ẩn mật khẩu". */
    showLabel: string;
    hideLabel: string;
    className?: string;
    ref?: Ref<HTMLInputElement>;
  };

/** Password input with a show/hide toggle at its end (48px buyer field). */
export function PasswordField({
  label,
  optionalText,
  labelAddon,
  notice,
  helper,
  error,
  showLabel,
  hideLabel,
  className,
  ...inputProps
}: PasswordFieldProps) {
  const [isVisible, setIsVisible] = useState(false);
  return (
    <FieldShell {...{ label, optionalText, labelAddon, notice, helper, error, className }}>
      {({ id, describedBy, isInvalid }) => (
        <div className="relative">
          <input
            id={id}
            type={isVisible ? "text" : "password"}
            aria-invalid={isInvalid || undefined}
            aria-describedby={describedBy}
            className={cn(
              CONTROL_CLASS,
              "h-3xl pr-3xl",
              isInvalid ? "border-danger" : "border-border-strong",
            )}
            {...inputProps}
          />
          <button
            type="button"
            onClick={() => setIsVisible((value) => !value)}
            aria-label={isVisible ? hideLabel : showLabel}
            aria-controls={id}
            className="absolute inset-y-0 right-0 inline-flex w-3xl items-center justify-center rounded-sm text-ink-muted hover:text-ink"
          >
            {isVisible ? (
              <EyeOff aria-hidden size={20} strokeWidth={1.75} />
            ) : (
              <Eye aria-hidden size={20} strokeWidth={1.75} />
            )}
          </button>
        </div>
      )}
    </FieldShell>
  );
}
