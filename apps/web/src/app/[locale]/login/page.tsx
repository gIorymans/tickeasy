import { resolvePageLocale } from "@/i18n/page-locale";
import { Suspense } from "react";
import { buildPageMetadata, PendingPage } from "@/components/feedback/pending-page";
import { SessionEndedNotice } from "@/components/feedback/session-ended-notice";

export const generateMetadata = buildPageMetadata("login");

/** Sign-in form is built in TASK 05; the session-ended notice from TASK 01 is already wired. */
export default async function LoginPage() {
  await resolvePageLocale();
  return (
    <PendingPage
      titleKey="login"
      notice={
        <Suspense fallback={null}>
          <SessionEndedNotice />
        </Suspense>
      }
    />
  );
}
