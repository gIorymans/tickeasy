"use client";

import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";

interface QuantityStepperProps {
  /** Ticket class name, used in the accessible labels. */
  name: string;
  value: number;
  onChange: (value: number) => void;
  /** False once a limit is reached; the reason is shown next to the stepper. */
  canIncrease: boolean;
  /** Id of the sentence explaining why "+" is locked. */
  limitId?: string;
  isDisabled?: boolean;
}

const BUTTON_CLASS =
  "inline-flex size-tap-min shrink-0 items-center justify-center text-ink transition-colors duration-120 ease-out hover:bg-neutral disabled:cursor-not-allowed disabled:text-border-strong disabled:hover:bg-transparent";

/** `quantity-stepper` (132 x 44px): minus, quantity, plus, for GA ticket classes. */
export function QuantityStepper({ name, value, onChange, canIncrease, limitId, isDisabled = false }: QuantityStepperProps) {
  const t = useTranslations("Booking.stepper");

  return (
    <div
      role="group"
      aria-label={t("label", { name })}
      className="inline-flex h-tap-min w-[132px] shrink-0 items-stretch overflow-hidden rounded-sm border border-border-strong bg-surface"
    >
      <button
        type="button"
        aria-label={t("decrease", { name })}
        disabled={isDisabled || value <= 0}
        onClick={() => onChange(value - 1)}
        className={BUTTON_CLASS}
      >
        <Minus aria-hidden size={20} strokeWidth={1.75} />
      </button>
      <output aria-live="polite" className="flex flex-1 items-center justify-center text-price-md text-ink">
        {value}
      </output>
      <button
        type="button"
        aria-label={t("increase", { name })}
        aria-describedby={canIncrease ? undefined : limitId}
        disabled={isDisabled || !canIncrease}
        onClick={() => onChange(value + 1)}
        className={BUTTON_CLASS}
      >
        <Plus aria-hidden size={20} strokeWidth={1.75} />
      </button>
    </div>
  );
}
