"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { OrgMessage } from "@/components/organization/access-denied";
import { OrgPageContainer } from "@/components/organization/org-page";
import { Button } from "@/components/ui/button";

/** System error boundary of the workspace screens, with a retry action. */
export default function OrgErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useTranslations("OrgAccess");

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <OrgPageContainer>
      <OrgMessage
        title={t("systemTitle")}
        body={t("systemBody")}
        action={
          <Button variant="secondary" size="compact" onClick={() => retry()}>
            {t("retry")}
          </Button>
        }
      />
    </OrgPageContainer>
  );
}
