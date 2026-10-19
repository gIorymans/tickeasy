import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { AuthCardLoading } from "@/components/auth/auth-card";
import { RegisterScreen } from "@/components/auth/register-screen";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("register");

/** Sign-up (TASK 05.2) and the email OTP that activates the account (TASK 05.3). Reads `returnUrl`. */
export default async function RegisterPage() {
  await resolvePageLocale();
  return <RegisterContent />;
}

function RegisterContent() {
  const t = useTranslations("Register");
  return (
    <Suspense fallback={<AuthCardLoading title={t("title")} label={t("loading")} />}>
      <RegisterScreen />
    </Suspense>
  );
}
