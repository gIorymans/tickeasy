import { useTranslations } from "next-intl";
import { OrgMessage } from "@/components/organization/access-denied";
import { OrgPageContainer } from "@/components/organization/org-page";
import { ButtonLink } from "@/components/ui/button-link";
import { ORG_ROUTES } from "@/config/org-routes";

export default function OrgNotFound() {
  const t = useTranslations("OrgAccess");
  return (
    <OrgPageContainer>
      <OrgMessage
        title={t("notFoundTitle")}
        body={t("notFoundBody")}
        action={
          <ButtonLink href={ORG_ROUTES.events} variant="secondary" size="compact">
            {t("backToEvents")}
          </ButtonLink>
        }
      />
    </OrgPageContainer>
  );
}
