"use client";

import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import type { Ref } from "react";
import {
  Button,
  FieldError,
  Label,
  ListBox,
  ListBoxItem,
  Popover,
  Select,
  SelectValue,
  type Key,
} from "react-aria-components";
import { cn } from "@/lib/cn";

export interface SelectOption {
  id: string;
  label: string;
}

interface SelectFieldProps {
  label: string;
  options: readonly SelectOption[];
  /** Id of the selected option; empty while nothing is chosen. */
  value: string;
  onChange: (id: string) => void;
  /** Leading icon inside the trigger, e.g. a map pin for cities. */
  icon?: LucideIcon;
  isOpen?: boolean;
  onOpenChange?: (isOpen: boolean) => void;
  triggerRef?: Ref<HTMLButtonElement>;
  /**
   * `stacked`: label above the field (DESIGN.md default).
   * `inline-lg`: from 1024px the label sits on the same line, left of the field, so the
   * control lines up with a row of chips; it stays visible either way.
   */
  labelPlacement?: "stacked" | "inline-lg";
  /** Shown while nothing is chosen. */
  placeholder?: string;
  /** What is wrong and how to fix it, below the field. */
  errorMessage?: string | null;
  isDisabled?: boolean;
  onBlur?: () => void;
  /** `regular` 48px (buyer pages), `compact` 44px (organization workspace). */
  size?: "regular" | "compact";
  /** Name of the hidden native select, so browsers can autofill and identify the field. */
  name?: string;
  className?: string;
}

/**
 * Single-choice dropdown styled as DESIGN.md `input-field`, with the label always visible.
 * Built on react-aria `Select` for keyboard and screen reader support.
 */
export function SelectField({
  label,
  options,
  value,
  onChange,
  icon: Icon,
  isOpen,
  onOpenChange,
  triggerRef,
  labelPlacement = "stacked",
  placeholder,
  errorMessage,
  isDisabled,
  onBlur,
  size = "regular",
  name,
  className,
}: SelectFieldProps) {
  const handleChange = (key: Key | null) => {
    if (key !== null) onChange(String(key));
  };

  return (
    <Select
      name={name}
      value={value || null}
      placeholder={placeholder}
      isInvalid={Boolean(errorMessage)}
      isDisabled={isDisabled}
      onBlur={onBlur}
      onChange={handleChange}
      isOpen={isOpen}
      onOpenChange={onOpenChange}
      className={cn(
        "flex min-w-0 flex-col gap-xs",
        labelPlacement === "inline-lg" && "lg:flex-row lg:items-center lg:gap-sm",
        className,
      )}
    >
      <Label
        className={cn(
          "text-label-md text-ink-muted",
          labelPlacement === "inline-lg" && "lg:shrink-0 lg:whitespace-nowrap",
        )}
      >
        {label}
      </Label>
      <Button
        ref={triggerRef}
        className={cn(
          "flex w-full items-center gap-sm rounded-sm border bg-surface px-md text-left text-body-md text-ink outline-none data-[disabled]:bg-neutral data-[disabled]:text-ink-muted data-[focus-visible]:border-info data-[focus-visible]:ring-1 data-[focus-visible]:ring-info",
          size === "regular" ? "h-3xl" : "h-tap-min",
          errorMessage ? "border-danger" : "border-border-strong",
        )}
      >
        {Icon && <Icon aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-ink-subtle" />}
        <SelectValue className="min-w-0 flex-1 truncate data-[placeholder]:text-ink-subtle" />
        <ChevronDown aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
      </Button>
      {errorMessage && <FieldError className="text-body-sm text-danger">{errorMessage}</FieldError>}
      <Popover
        placement="bottom start"
        className="max-h-[320px] w-(--trigger-width) overflow-auto rounded-md bg-surface py-xs shadow-overlay outline-none"
      >
        <ListBox className="outline-none">
          {options.map((option) => (
            <ListBoxItem
              key={option.id}
              id={option.id}
              textValue={option.label}
              className="flex min-h-tap-min cursor-pointer items-center justify-between gap-md px-lg text-body-md text-ink outline-none data-[focused]:bg-neutral data-[selected]:font-semibold"
            >
              {({ isSelected }) => (
                <>
                  <span>{option.label}</span>
                  {isSelected && (
                    <Check aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
                  )}
                </>
              )}
            </ListBoxItem>
          ))}
        </ListBox>
      </Popover>
    </Select>
  );
}
