"use client";

import { Check } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { useTranslations } from "next-intl";
import { Radio, RadioGroup } from "react-aria-components";
import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { PaymentMethod } from "@/types/payment";
import { PaymentMethodLogo } from "./payment-method-logo";

const HEADING_ID = "payment-methods-heading";
const ICON_SIZE = 24;

/** Brand icon from `payment_methods.icon_url`; decorative, the name is written next to it. */
export function PaymentMethodIcon({ iconUrl }: { iconUrl: string | null }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  if (!iconUrl || failedUrl === iconUrl) return null;
  return (
    <Image
      onError={() => setFailedUrl(iconUrl)}
      src={iconUrl}
      alt=""
      width={ICON_SIZE}
      height={ICON_SIZE}
      unoptimized
      className="size-xl shrink-0 rounded-sm"
    />
  );
}

interface PaymentMethodListProps {
  methods: PaymentMethod[] | undefined;
  isPending: boolean;
  isError: boolean;
  isRetrying: boolean;
  onRetry: () => void;
  selectedCode: string | null;
  onSelect: (code: string) => void;
  isDisabled: boolean;
}

/**
 * "Phương thức thanh toán": the active methods from the gateway as a radio list, each with its
 * brand logo; the picked row turns primary yellow. Loading, failed and empty states keep the hold
 * running and say so.
 */
export function PaymentMethodList({
  methods,
  isPending,
  isError,
  isRetrying,
  onRetry,
  selectedCode,
  onSelect,
  isDisabled,
}: PaymentMethodListProps) {
  const t = useTranslations("Booking.payment");
  const tBooking = useTranslations("Booking");

  const retryButton = (
    <Button variant="secondary" onClick={onRetry} disabled={isRetrying}>
      {isRetrying ? tBooking("retrying") : tBooking("retry")}
    </Button>
  );

  let content;
  if (isPending) {
    content = (
      <div role="status" className="flex items-center gap-md bg-surface p-lg">
        <span className="sr-only">{t("methodsLoading")}</span>
        <span aria-hidden className="size-xl rounded-sm bg-border" />
        <span aria-hidden className="h-lg w-1/3 rounded-sm bg-border" />
      </div>
    );
  } else if (isError || !methods) {
    content = <InlineError message={t("methodsError")} action={retryButton} />;
  } else if (methods.length === 0) {
    content = (
      <div className="flex flex-col items-start gap-md bg-surface p-lg">
        <p className="text-body-md text-ink">{t("methodsEmpty")}</p>
        {retryButton}
      </div>
    );
  } else {
    content = (
      <RadioGroup
        aria-labelledby={HEADING_ID}
        value={selectedCode}
        onChange={onSelect}
        isDisabled={isDisabled}
        className="flex flex-col gap-sm"
      >
        {methods.map((method) => (
          <Radio
            key={method.code}
            value={method.code}
            className={({ isSelected, isDisabled: disabled }) =>
              cn(
                "flex min-h-tap-min items-center gap-md rounded-sm p-lg transition-colors duration-120 ease-out",
                // The native radio is visually hidden, so the focus ring is drawn on the row.
                "data-[focus-visible]:outline-solid data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-info",
                isSelected ? "bg-primary text-on-primary" : "bg-surface text-ink",
                disabled ? "cursor-not-allowed" : "cursor-pointer",
              )
            }
          >
            {({ isSelected }) => (
              <>
                <PaymentMethodLogo provider={method.provider} />
                <span className="min-w-0 flex-1 text-label-lg break-words">{method.displayName}</span>
                {isSelected && <Check aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />}
              </>
            )}
          </Radio>
        ))}
      </RadioGroup>
    );
  }

  return (
    <section aria-labelledby={HEADING_ID} className="flex flex-col gap-md">
      <h2 id={HEADING_ID} className="text-headline-sm text-ink">
        {t("methodsHeading")}
      </h2>
      <div className="-mx-margin-mobile md:mx-0">{content}</div>
    </section>
  );
}
