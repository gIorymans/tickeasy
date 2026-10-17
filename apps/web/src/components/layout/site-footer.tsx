import { useTranslations } from "next-intl";
import { ROUTES } from "@/config/routes";
import { SUPPORT_CONTACT } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { Container } from "./container";

const LINK_CLASS =
  "inline-flex min-h-tap-min items-center text-body-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline";

/** Global footer: policies, support contact and the organizer sign-up entry. */
export function SiteFooter() {
  const t = useTranslations("Footer");
  const hasSupportContact = SUPPORT_CONTACT.email !== null || SUPPORT_CONTACT.phone !== null;

  return (
    <footer className="border-t border-border bg-surface py-2xl">
      <Container className="flex flex-col gap-xl md:flex-row md:gap-3xl">
        <p className="text-headline-sm text-ink md:mr-auto">Tickeasy</p>

        <nav aria-labelledby="footer-policies">
          <h2 id="footer-policies" className="text-label-md text-ink">
            {t("policiesHeading")}
          </h2>
          <ul className="mt-xs">
            <li>
              <Link href={ROUTES.termsOfUse} className={LINK_CLASS}>
                {t("termsOfUse")}
              </Link>
            </li>
            <li>
              <Link href={ROUTES.privacyPolicy} className={LINK_CLASS}>
                {t("privacyPolicy")}
              </Link>
            </li>
            <li>
              <Link href={ROUTES.refundPolicy} className={LINK_CLASS}>
                {t("refundPolicy")}
              </Link>
            </li>
          </ul>
        </nav>

        {hasSupportContact && (
          <section aria-labelledby="footer-support">
            <h2 id="footer-support" className="text-label-md text-ink">
              {t("supportHeading")}
            </h2>
            <ul className="mt-xs">
              {SUPPORT_CONTACT.email && (
                <li>
                  <a href={`mailto:${SUPPORT_CONTACT.email}`} className={LINK_CLASS}>
                    {t("supportEmail")}: {SUPPORT_CONTACT.email}
                  </a>
                </li>
              )}
              {SUPPORT_CONTACT.phone && (
                <li>
                  <a href={`tel:${SUPPORT_CONTACT.phone}`} className={LINK_CLASS}>
                    {t("supportPhone")}: {SUPPORT_CONTACT.phone}
                  </a>
                </li>
              )}
            </ul>
          </section>
        )}

        <nav aria-labelledby="footer-organizer">
          <h2 id="footer-organizer" className="text-label-md text-ink">
            {t("organizerHeading")}
          </h2>
          <ul className="mt-xs">
            <li>
              <Link href={ROUTES.organizerRegistration} className={LINK_CLASS}>
                {t("becomeOrganizer")}
              </Link>
            </li>
          </ul>
        </nav>
      </Container>
    </footer>
  );
}
