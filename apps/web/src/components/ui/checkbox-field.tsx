"use client";

import { Check } from "lucide-react";
import { useId, type SyntheticEvent, type ReactNode, type RefObject } from "react";
import { Checkbox } from "react-aria-components";
import { cn } from "@/lib/cn";

interface CheckboxFieldProps {
  name: string;
  isSelected: boolean;
  onChange: (selected: boolean) => void;
  /** Label next to the box; may contain links. */
  children: ReactNode;
  /** Note under the label (`input-helper`). */
  helper?: ReactNode;
  /** What is wrong and how to fix it (`input-helper-error`). */
  errorMessage?: string | null;
  /** Red box without any message text. */
  isInvalid?: boolean;
  isDisabled?: boolean;
  /** The hidden native checkbox, e.g. focused when a form is submitted without a required tick. */
  inputRef?: RefObject<HTMLInputElement | null>;
}

/**
 * A link inside the label must open its page, not tick the box. The checkbox listens to presses on
 * the whole label, so presses that start on a link stop here and never reach it.
 */
const keepLinkPress = (event: SyntheticEvent) => {
  if (event.target instanceof Element && event.target.closest("a")) event.stopPropagation();
};

/** Checkbox with a 24px box (ink when ticked), its label, an optional note and an error below. */
export function CheckboxField({
  name,
  isSelected,
  onChange,
  children,
  helper,
  errorMessage,
  isInvalid: isInvalidProp = false,
  isDisabled = false,
  inputRef,
}: CheckboxFieldProps) {
  const isInvalid = isInvalidProp || Boolean(errorMessage);
  const id = useId();
  const helperId = `${id}-helper`;
  const errorId = `${id}-error`;
  const describedBy = [helper && helperId, errorMessage && errorId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-xs">
      <Checkbox
        name={name}
        isSelected={isSelected}
        isDisabled={isDisabled}
        isInvalid={isInvalid}
        onChange={onChange}
        inputRef={inputRef}
        aria-describedby={describedBy}
        className={({ isFocusVisible, isDisabled: disabled }) =>
          cn(
            "flex items-start gap-md rounded-sm py-xs",
            disabled ? "cursor-not-allowed" : "cursor-pointer",
            isFocusVisible && "ring-2 ring-info",
          )
        }
      >
        {({ isSelected: checked }) => (
          <>
            <span
              aria-hidden
              className={cn(
                "mt-[2px] inline-flex size-xl shrink-0 items-center justify-center rounded-sm border",
                checked
                  ? "border-ink bg-ink text-on-ink"
                  : isInvalid
                    ? "border-danger bg-surface"
                    : "border-border-strong bg-surface",
              )}
            >
              {checked && <Check size={16} strokeWidth={2.5} />}
            </span>
            <span
              className="text-body-md text-ink"
              onPointerDown={keepLinkPress}
              onPointerUp={keepLinkPress}
              onMouseDown={keepLinkPress}
              onMouseUp={keepLinkPress}
              onTouchStart={keepLinkPress}
              onClick={keepLinkPress}
              onKeyDown={keepLinkPress}
              onKeyUp={keepLinkPress}
            >
              {children}
            </span>
          </>
        )}
      </Checkbox>
      {helper && (
        <p id={helperId} className="pl-[calc(var(--spacing-xl)+var(--spacing-md))] text-body-sm text-ink-subtle">
          {helper}
        </p>
      )}
      {errorMessage && (
        <p id={errorId} className="text-body-sm text-danger">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
