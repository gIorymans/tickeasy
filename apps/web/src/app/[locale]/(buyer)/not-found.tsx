import { useTranslations } from "next-intl";
import { StatusMessage } from "@/components/feedback/status-message";
import { ButtonLink } from "@/components/ui/button-link";
import { ROUTES } from "@/config/routes";

export default function NotFound() {
  const t = useTranslations("Errors");

  return (
    <StatusMessage
      title={t("notFoundTitle")}
      description={t("notFoundBody")}
      actions={<ButtonLink href={ROUTES.home}>{t("backHome")}</ButtonLink>}
    />
  );
}
