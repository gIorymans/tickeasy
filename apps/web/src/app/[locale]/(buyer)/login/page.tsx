import { useTranslations } from "next-intl";
import { Suspense } from "react";
import { SignInForm } from "@/components/auth/sign-in-form";
import { buildPageMetadata } from "@/components/feedback/pending-page";
import { Container } from "@/components/layout/container";
import { resolvePageLocale } from "@/i18n/page-locale";

export const generateMetadata = buildPageMetadata("login");

/**
 * Sign-in with email and password (TASK 05.1). Google sign-in, CAPTCHA and the unverified-email
 * OTP step are not built yet. The form reads `returnUrl` and the session-ended `reason`.
 */
export default async function LoginPage() {
  await resolvePageLocale();
  return <LoginContent />;
}

function LoginContent() {
  const t = useTranslations("Login");
  return (
    <Container className="py-2xl md:py-3xl">
      <div className="grid grid-cols-1 md:grid-cols-12 md:gap-x-gutter-desktop">
        <section className="flex flex-col gap-xl bg-surface p-lg md:col-span-8 md:p-2xl lg:col-span-5">
          <h1 className="text-headline-lg text-ink">{t("title")}</h1>
          {/* The form reads the query string, which is only known at request time. */}
          <Suspense fallback={<p role="status" className="text-body-md text-ink-muted">{t("loading")}</p>}>
            <SignInForm />
          </Suspense>
        </section>
      </div>
    </Container>
  );
}
