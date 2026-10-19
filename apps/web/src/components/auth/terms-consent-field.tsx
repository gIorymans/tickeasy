"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, type ReactNode, type RefObject } from "react";
import { Checkbox } from "react-aria-components";
import { ROUTES } from "@/config/routes";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

interface TermsConsentFieldProps {
  isSelected: boolean;
  onChange: (selected: boolean) => void;
  errorMessage?: string | null;
  isDisabled?: boolean;
  /** The hidden native checkbox, focused when the form is submitted without consent. */
  inputRef?: RefObject<HTMLInputElement | null>;
}

/**
 * Required acceptance of the terms of use and the personal data policy (business rule 2.1). Both
 * documents open in a new tab so the form keeps what was typed.
 */
export function TermsConsentField({
  isSelected,
  onChange,
  errorMessage,
  isDisabled = false,
  inputRef,
}: TermsConsentFieldProps) {
  const t = useTranslations("Register");
  const errorId = useId();
  const policyLink = (href: string) => {
    const renderLink = (chunks: ReactNode) => (
      <PolicyLink href={href} newTabLabel={t("newTab")}>
        {chunks}
      </PolicyLink>
    );
    return renderLink;
  };

  return (
    <div className="flex flex-col gap-xs">
      <Checkbox
        name="acceptedTerms"
        isSelected={isSelected}
        isDisabled={isDisabled}
        isInvalid={Boolean(errorMessage)}
        onChange={onChange}
        inputRef={inputRef}
        aria-describedby={errorMessage ? errorId : undefined}
        className={({ isFocusVisible }) =>
          cn("flex cursor-pointer items-start gap-md rounded-sm py-xs", isFocusVisible && "ring-2 ring-info")
        }
      >
        {({ isSelected: checked }) => (
          <>
            <span
              aria-hidden
              className={cn(
                "mt-[2px] inline-flex size-xl shrink-0 items-center justify-center rounded-sm border",
                checked ? "border-ink bg-ink text-on-ink" : errorMessage ? "border-danger bg-surface" : "border-border-strong bg-surface",
              )}
            >
              {checked && <Check size={16} strokeWidth={2.5} />}
            </span>
            <span className="text-body-md text-ink">
              {t.rich("terms", {
                terms: policyLink(ROUTES.termsOfUse),
                privacy: policyLink(ROUTES.privacyPolicy),
              })}
            </span>
          </>
        )}
      </Checkbox>
      {errorMessage && (
        <p id={errorId} className="text-body-sm text-danger">
          {errorMessage}
        </p>
      )}
    </div>
  );
}

interface PolicyLinkProps {
  href: string;
  /** "(mở trong thẻ mới)", read by screen readers only. */
  newTabLabel: string;
  children: ReactNode;
}

function PolicyLink({ href, newTabLabel, children }: PolicyLinkProps) {
  return (
    <Link href={href} target="_blank" rel="noopener" className="font-semibold text-ink underline underline-offset-4">
      {children}
      <span className="sr-only"> {newTabLabel}</span>
    </Link>
  );
}
