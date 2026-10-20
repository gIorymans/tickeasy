import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { AuthCardLoading } from "@/components/auth/auth-card";
import { ForgotPasswordScreen } from "@/components/auth/forgot-password-screen";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("forgotPassword");

/** Forgot and reset password with an email code (TASK 05.4). Reads `returnUrl`. */
export default async function ForgotPasswordPage() {
  await resolvePageLocale();
  return <ForgotPasswordContent />;
}

function ForgotPasswordContent() {
  const t = useTranslations("ForgotPassword");
  return (
    <Suspense fallback={<AuthCardLoading title={t("title")} label={t("loading")} />}>
      <ForgotPasswordScreen />
    </Suspense>
  );
}
