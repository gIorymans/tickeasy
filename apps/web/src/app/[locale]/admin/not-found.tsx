import { useTranslations } from "next-intl";
import { AdminMessage, AdminPage } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { ADMIN_ROUTES } from "@/config/admin-routes";
import { Link } from "@/i18n/navigation";

/** 404 inside the admin area, keeping its chrome, with the way back to "Việc cần xử lý". */
export default function AdminNotFound() {
  const t = useTranslations("AdminAccess");
  return (
    <AdminPage>
      <AdminMessage
        title={t("notFoundTitle")}
        body={t("notFoundBody")}
        action={
          <Link href={ADMIN_ROUTES.inbox} className={adminButtonVariants({ variant: "secondary" })}>
            {t("backToInbox")}
          </Link>
        }
      />
    </AdminPage>
  );
}
