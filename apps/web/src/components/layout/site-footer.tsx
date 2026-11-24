import { Mail, MapPin, Phone, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ROUTES } from "@/config/routes";
import { SUPPORT_CONTACT } from "@/config/site";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { AppStoreBadges } from "./app-store-badges";
import { BrandLogo } from "./brand-logo";
import { Container } from "./container";

const LINK_CLASS =
  "inline-flex min-h-tap-min items-center text-body-sm text-ink-muted underline-offset-4 hover:text-ink hover:underline";

const HEADING_CLASS = "text-label-md text-ink";

interface ContactItemProps {
  icon: LucideIcon;
  label: string;
  /** Link target; the address has none and is plain text. */
  href?: string;
  children: ReactNode;
}

/** One contact line: icon, label and value, so the value is never read without its meaning. */
function ContactItem({ icon: Icon, label, href, children }: ContactItemProps) {
  const body = (
    <>
      <Icon aria-hidden size={20} strokeWidth={1.75} className="mt-[2px] shrink-0 text-ink-subtle" />
      <span className="min-w-0 break-words">
        <span className="text-ink">{label}:</span> {children}
      </span>
    </>
  );
  return (
    <li>
      {href ? (
        <a href={href} className={cn(LINK_CLASS, "items-start gap-sm py-[11px]")}>
          {body}
        </a>
      ) : (
        <p className="flex items-start gap-sm py-[11px] text-body-sm text-ink-muted">{body}</p>
      )}
    </li>
  );
}

/** Global footer: brand and contact, policies, the organizer sign-up entry and the mobile app. */
export function SiteFooter() {
  const t = useTranslations("Footer");
  const tMeta = useTranslations("Metadata");
  const { email, phone, address } = SUPPORT_CONTACT;
  const hasSupportContact = email !== null || phone !== null || address !== null;

  return (
    <footer className="border-t border-border bg-surface">
      <Container className="grid grid-cols-2 gap-x-lg gap-y-2xl py-2xl md:py-3xl lg:grid-cols-12 lg:gap-xl">
        <div className="col-span-2 flex flex-col gap-md lg:col-span-4">
          <BrandLogo />
          <p className="text-body-sm text-ink-muted">{tMeta("description")}</p>
          {hasSupportContact && (
            <section aria-labelledby="footer-support">
              <h2 id="footer-support" className="sr-only">
                {t("supportHeading")}
              </h2>
              <ul>
                {phone && (
                  <ContactItem icon={Phone} label={t("supportPhone")} href={`tel:${phone.replace(/\s/g, "")}`}>
                    {phone}
                  </ContactItem>
                )}
                {email && (
                  <ContactItem icon={Mail} label={t("supportEmail")} href={`mailto:${email}`}>
                    {email}
                  </ContactItem>
                )}
                {address && (
                  <ContactItem icon={MapPin} label={t("supportAddress")}>
                    {address}
                  </ContactItem>
                )}
              </ul>
            </section>
          )}
        </div>

        <nav aria-labelledby="footer-policies" className="lg:col-span-3">
          <h2 id="footer-policies" className={HEADING_CLASS}>
            {t("policiesHeading")}
          </h2>
          <ul className="mt-xs">
            <li>
              <Link href={ROUTES.termsOfUse} target="_blank" rel="noopener" className={LINK_CLASS}>
                {t("termsOfUse")}<span className="sr-only"> {t("newTab")}</span>
              </Link>
            </li>
            <li>
              <Link href={ROUTES.privacyPolicy} target="_blank" rel="noopener" className={LINK_CLASS}>
                {t("privacyPolicy")}<span className="sr-only"> {t("newTab")}</span>
              </Link>
            </li>
            <li>
              <Link href={ROUTES.refundPolicy} target="_blank" rel="noopener" className={LINK_CLASS}>
                {t("refundPolicy")}<span className="sr-only"> {t("newTab")}</span>
              </Link>
            </li>
          </ul>
        </nav>

        <nav aria-labelledby="footer-organizer" className="lg:col-span-2">
          <h2 id="footer-organizer" className={HEADING_CLASS}>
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

        <section aria-labelledby="footer-apps" className="col-span-2 flex flex-col gap-md lg:col-span-3">
          <h2 id="footer-apps" className={HEADING_CLASS}>
            {t("appsHeading")}
          </h2>
          <AppStoreBadges />
        </section>
      </Container>

      <div className="border-t border-border">
        <Container className="py-lg">
          <p className="text-body-sm text-ink-subtle">{t("copyright")}</p>
        </Container>
      </div>
    </footer>
  );
}
