"use client";

import { useTranslations } from "next-intl";
import type { ReactNode, RefObject } from "react";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { ROUTES } from "@/config/routes";
import { Link } from "@/i18n/navigation";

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
  const policyLink = (href: string) => {
    const renderLink = (chunks: ReactNode) => (
      <PolicyLink href={href} newTabLabel={t("newTab")}>
        {chunks}
      </PolicyLink>
    );
    return renderLink;
  };

  return (
    <CheckboxField
      name="acceptedTerms"
      isSelected={isSelected}
      isDisabled={isDisabled}
      errorMessage={errorMessage}
      onChange={onChange}
      inputRef={inputRef}
    >
      {t.rich("terms", {
        terms: policyLink(ROUTES.termsOfUse),
        privacy: policyLink(ROUTES.privacyPolicy),
      })}
    </CheckboxField>
  );
}

/**
 * Notice under the Google button on the sign-in screen. Google can create an account from there
 * too, so continuing counts as accepting the terms (business rule 2.1).
 */
export function GoogleTermsNotice() {
  const t = useTranslations("Register");
  const tLogin = useTranslations("Login");
  const policyLink = (href: string) => {
    const renderLink = (chunks: ReactNode) => (
      <PolicyLink href={href} newTabLabel={t("newTab")}>
        {chunks}
      </PolicyLink>
    );
    return renderLink;
  };

  return (
    <p className="text-body-sm text-ink-muted">
      {tLogin.rich("googleTerms", {
        terms: policyLink(ROUTES.termsOfUse),
        privacy: policyLink(ROUTES.privacyPolicy),
      })}
    </p>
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
