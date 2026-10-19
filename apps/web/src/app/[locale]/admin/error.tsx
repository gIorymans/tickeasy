"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { AdminPage, AdminPageHeader } from "@/components/admin/admin-page";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminNotice } from "@/components/admin/ui/admin-notice";

/**
 * System error of one admin page. It replaces only the page content: the app bar and the
 * navigation stay usable, and "Thử lại" reloads the failed content.
 */
export default function AdminErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useTranslations("AdminAccess");

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <AdminPage>
      <AdminPageHeader title={t("systemTitle")} />
      <AdminNotice
        tone="danger"
        message={error.digest ? `${t("systemBody")} ${t("errorReference", { digest: error.digest })}` : t("systemBody")}
        action={
          <button type="button" onClick={() => retry()} className={adminButtonVariants({ variant: "secondary" })}>
            {t("retry")}
          </button>
        }
      />
    </AdminPage>
  );
}
