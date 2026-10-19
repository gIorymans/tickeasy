import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { ButtonLink } from "@/components/ui/button-link";
import { ORG_ROUTES } from "@/config/org-routes";

interface AccessDeniedProps {
  /** `event` explains that the member is not assigned to the event. */
  scope?: "page" | "event";
  /** `h2` inside an event profile, where the event name is the page heading. */
  headingLevel?: "h1" | "h2";
}

/** "Không có quyền truy cập" for a page or event outside the member's role or assignments. */
export function AccessDenied({ scope = "page", headingLevel = "h1" }: AccessDeniedProps) {
  const t = useTranslations("OrgAccess");

  return (
    <OrgMessage
      headingLevel={headingLevel}
      title={t("forbiddenTitle")}
      body={scope === "event" ? t("forbiddenEventBody") : t("forbiddenBody")}
      action={
        <ButtonLink href={ORG_ROUTES.events} variant="secondary" size="compact">
          {t("backToEvents")}
        </ButtonLink>
      }
    />
  );
}

interface OrgMessageProps {
  title: string;
  body: string;
  action?: ReactNode;
  /** Heading level: `h1` for a whole page, `h2` inside an event profile. */
  headingLevel?: "h1" | "h2";
}

/** Full-width message block of the workspace: title, one sentence, one next step. */
export function OrgMessage({ title, body, action, headingLevel = "h1" }: OrgMessageProps) {
  const Heading = headingLevel;
  return (
    <div className="flex max-w-reading-max flex-col items-start gap-lg">
      <Heading className={headingLevel === "h1" ? "text-headline-lg text-ink" : "text-headline-md text-ink"}>
        {title}
      </Heading>
      <p className="text-body-md text-ink-muted">{body}</p>
      {action}
    </div>
  );
}
