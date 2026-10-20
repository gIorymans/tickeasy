import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { AuthCardLoading } from "@/components/auth/auth-card";
import { SignInScreen } from "@/components/auth/sign-in-screen";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("login");

/**
 * Sign-in (TASK 05.1): email and password or Google, the email OTP step for an account that was
 * never activated, and a CAPTCHA when the gateway asks for one. Reads `returnUrl`, the
 * session-ended `reason` and the Google `error`.
 */
export default async function LoginPage() {
  await resolvePageLocale();
  return <LoginContent />;
}

function LoginContent() {
  const t = useTranslations("Login");
  return (
    // The screen reads the query string, which is only known at request time.
    <Suspense fallback={<AuthCardLoading title={t("title")} label={t("loading")} />}>
      <SignInScreen />
    </Suspense>
  );
}
