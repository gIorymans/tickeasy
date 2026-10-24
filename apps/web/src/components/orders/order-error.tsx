import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { ROUTES } from "@/config/routes";
import { isApiError } from "@/lib/api/api-error";

/** Read failure stays inline with a concrete recovery action; inaccessible IDs reveal no data. */
export function OrderError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const t = useTranslations("Orders");
  const missing =
    isApiError(error) && (error.status === 404 || error.status === 403);
  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-lg bg-surface p-xl"
    >
      <h2 className="text-headline-sm text-ink">
        {t(missing ? "notFound" : "loadError")}
      </h2>
      <p className="text-body-md text-ink-muted">
        {t(missing ? "notFoundBody" : "loadErrorBody")}
      </p>
      {missing ? (
        <ButtonLink href={ROUTES.orders} variant="secondary">
          {t("back")}
        </ButtonLink>
      ) : (
        <Button variant="secondary" onClick={retry}>
          {t("retry")}
        </Button>
      )}
    </div>
  );
}
