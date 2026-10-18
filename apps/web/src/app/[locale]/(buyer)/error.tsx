"use client";

import { useTranslations } from "next-intl";
import { useEffect } from "react";
import { StatusMessage } from "@/components/feedback/status-message";
import { Button } from "@/components/ui/button";

/** System error boundary for every buyer screen, with a retry action. */
export default function ErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useTranslations("Errors");

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusMessage
      title={t("systemTitle")}
      description={t("systemBody")}
      actions={<Button onClick={() => retry()}>{t("retry")}</Button>}
    >
      {error.digest && (
        <p className="text-body-sm text-ink-subtle">
          {t("errorReference", { digest: error.digest })}
        </p>
      )}
    </StatusMessage>
  );
}
