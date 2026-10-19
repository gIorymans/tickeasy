import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button-link";
import { ROUTES } from "@/config/routes";
import { resolvePageLocale } from "@/i18n/page-locale";
import type messages from "@/messages/vi.json";
import { StatusMessage } from "./status-message";

export type PageTitleKey = keyof (typeof messages)["Pages"];

interface PendingPageProps {
  titleKey: PageTitleKey;
  /** Hide the home link on the home page itself. */
  showHomeLink?: boolean;
  notice?: ReactNode;
}

/**
 * Placeholder for a screen owned by a later task, so links from the shared shell
 * lead to an honest "not available yet" page instead of a dead end.
 */
export function PendingPage({ titleKey, showHomeLink = true, notice }: PendingPageProps) {
  const tPages = useTranslations("Pages");
  const t = useTranslations("Pending");

  return (
    <StatusMessage
      title={tPages(titleKey)}
      description={t("body")}
      notice={notice}
      actions={
        showHomeLink && (
          <ButtonLink href={ROUTES.home} variant="secondary">
            {t("backHome")}
          </ButtonLink>
        )
      }
    />
  );
}

/** Builds `generateMetadata` that uses the page title from the `Pages` messages. */
export function buildPageMetadata(titleKey: PageTitleKey) {
  return async function generateMetadata(): Promise<Metadata> {
    const locale = await resolvePageLocale();
    const t = await getTranslations({ locale, namespace: "Pages" });
    return { title: t(titleKey) };
  };
}
