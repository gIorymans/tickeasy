"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { useResendOrderTickets } from "@/hooks/use-orders";
import { isApiError } from "@/lib/api/api-error";

/** Inline delivery feedback stays next to the action; a failed attempt can be retried. */
export function ResendTicketEmail({ orderId }: { orderId: string }) {
  const t = useTranslations("Orders");
  const apiMessage = useApiErrorMessage();
  const mutation = useResendOrderTickets(orderId);
  const limited = isApiError(mutation.error) && mutation.error.status === 429;
  return (
    <div className="flex flex-col gap-sm bg-surface p-xl">
      <Button
        variant="secondary"
        disabled={mutation.isPending || mutation.coolingDown}
        onClick={() => mutation.mutate()}
      >
        {t(mutation.isPending ? "sendingEmail" : "resendEmail")}
      </Button>
      <p role="status" className="text-body-sm break-words text-ink-muted">
        {mutation.data && t("emailSent", { email: mutation.data.email })}{" "}
        {mutation.coolingDown && t("emailCooldown")}
      </p>
      {mutation.isError && (
        <p role="alert" className="text-body-sm text-danger">
          {limited ? t("emailRateLimit") : (apiMessage(mutation.error) ?? t("emailError"))}
        </p>
      )}
    </div>
  );
}
