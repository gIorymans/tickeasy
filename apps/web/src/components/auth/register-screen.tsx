"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { RETURN_URL_PARAM } from "@/config/routes";
import type { EmailCodeChallenge } from "@/types/account";
import { AuthCard } from "./auth-card";
import { EmailVerificationStep } from "./email-verification-step";
import { RegisterForm, type RegisterDraft } from "./register-form";

const EMPTY_DRAFT: RegisterDraft = { fullName: "", email: "" };

/**
 * Sign-up screen (TASK 05.2): the form, then the email OTP that activates the account (TASK 05.3)
 * and finally `returnUrl`. "Đổi email đăng ký" goes back to the form with the name and email kept.
 */
export function RegisterScreen() {
  const t = useTranslations("Register");
  const returnUrl = useSearchParams().get(RETURN_URL_PARAM);
  const [draft, setDraft] = useState<RegisterDraft>(EMPTY_DRAFT);
  const [verification, setVerification] = useState<EmailCodeChallenge | null>(null);

  if (verification) {
    return (
      <EmailVerificationStep
        challenge={verification}
        origin="register"
        returnUrl={returnUrl}
        onBack={() => setVerification(null)}
      />
    );
  }

  return (
    <AuthCard title={t("title")}>
      <RegisterForm
        returnUrl={returnUrl}
        draft={draft}
        onRegistered={(challenge, nextDraft) => {
          setDraft(nextDraft);
          setVerification(challenge);
        }}
      />
    </AuthCard>
  );
}
