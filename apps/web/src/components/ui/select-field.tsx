"use client";

import { Check, ChevronDown, type LucideIcon } from "lucide-react";
import type { Ref } from "react";
import {
  Button,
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
  /** Id of the selected option. */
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
  className,
}: SelectFieldProps) {
  const handleChange = (key: Key | null) => {
    if (key !== null) onChange(String(key));
  };

  return (
    <Select
      value={value}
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
        className="flex h-3xl w-full items-center gap-sm rounded-sm border border-border-strong bg-surface px-md text-left text-body-md text-ink outline-none data-[focus-visible]:border-info data-[focus-visible]:ring-1 data-[focus-visible]:ring-info"
      >
        {Icon && <Icon aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-ink-subtle" />}
        <SelectValue className="min-w-0 flex-1 truncate" />
        <ChevronDown aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
      </Button>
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
