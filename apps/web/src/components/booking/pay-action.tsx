"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { PaymentMethod } from "@/types/payment";
import { PaymentMethodIcon } from "./payment-method-list";

/** Providers that pay with their own brand colours; every other one uses the primary button. */
const PAY_BUTTON_VARIANT: Record<string, "momo" | "zalopay"> = { MOMO: "momo", ZALOPAY: "zalopay" };

export interface PayActionState {
  /** Picked method; null while the list loads, failed or is empty. */
  method: PaymentMethod | null;
  isCreating: boolean;
  /** Why the button is disabled, shown next to it; null when it can be pressed. */
  disabledReason: string | null;
  onPay: () => void;
}

/**
 * "Thanh toán bằng MoMo" (`button-momo`, MoMo logo on the left), "Thanh toán bằng ZaloPay" in
 * ZaloPay's colours or, for another provider, the primary button. While the order is created the label reads "Đang tạo thanh toán..." and the
 * button is locked against repeated presses.
 */
export function PayButton({ action, className }: { action: PayActionState; className?: string }) {
  const t = useTranslations("Booking.payment");
  const { method, isCreating } = action;
  const isDisabled = isCreating || action.disabledReason !== null;
  const label = isCreating ? t("paying") : method ? t("pay", { method: method.displayName }) : t("payGeneric");

  return (
    <Button
      variant={PAY_BUTTON_VARIANT[method?.provider ?? ""] ?? "primary"}
      disabled={isDisabled}
      onClick={action.onPay}
      className={className}
    >
      {method && <PaymentMethodIcon iconUrl={method.iconUrl} />}
      {label}
    </Button>
  );
}

/** Desktop footer of the order summary: the terms tick, the failure, the button and its reason. */
export function PayActionPanel({
  action,
  terms,
  failure,
}: {
  action: PayActionState;
  terms: ReactNode;
  failure: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-md">
      {terms}
      {failure}
      <PayButton action={action} className="w-full" />
      {action.disabledReason && <DisabledReason reason={action.disabledReason} />}
    </div>
  );
}

function DisabledReason({ reason, className }: { reason: string; className?: string }) {
  return <p className={cn("text-body-sm text-ink-muted", className)}>{reason}</p>;
}
