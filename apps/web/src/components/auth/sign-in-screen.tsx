"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { RETURN_URL_PARAM } from "@/config/routes";
import type { EmailCodeChallenge } from "@/types/account";
import { AuthCard } from "./auth-card";
import { EmailVerificationStep } from "./email-verification-step";
import { SignInForm } from "./sign-in-form";

/**
 * Sign-in screen (TASK 05.1). When the account has not confirmed its email yet, the same page
 * moves on to the email OTP step and then to `returnUrl`.
 */
export function SignInScreen() {
  const t = useTranslations("Login");
  const returnUrl = useSearchParams().get(RETURN_URL_PARAM);
  const [verification, setVerification] = useState<EmailCodeChallenge | null>(null);

  if (verification) {
    return (
      <EmailVerificationStep
        challenge={verification}
        origin="login"
        returnUrl={returnUrl}
        onBack={() => setVerification(null)}
      />
    );
  }

  return (
    <AuthCard title={t("title")}>
      <SignInForm onEmailNotVerified={setVerification} />
    </AuthCard>
  );
}
