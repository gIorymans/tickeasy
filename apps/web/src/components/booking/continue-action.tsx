"use client";

import { useTranslations } from "next-intl";
import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";

export interface ContinueActionState {
  /** Id of the recipient form the button submits. */
  formId: string;
  isSubmitting: boolean;
  /** Why the last "Tiếp tục" did not open step 3, or null. */
  failureMessage: string | null;
}

/** "Tiếp tục": submits the recipient form from outside it; locked while saving (DESIGN.md buttons). */
export function ContinueButton({ action, className }: { action: ContinueActionState; className?: string }) {
  const t = useTranslations("Booking.details");
  return (
    <Button type="submit" form={action.formId} disabled={action.isSubmitting} className={className}>
      {action.isSubmitting ? t("continuing") : t("continue")}
    </Button>
  );
}

/** Desktop footer of the order summary: the failure and "Tiếp tục". */
export function ContinueActionPanel({ action }: { action: ContinueActionState }) {
  return (
    <div className="flex flex-col gap-md">
      {action.failureMessage && <InlineError message={action.failureMessage} />}
      <ContinueButton action={action} className="w-full" />
    </div>
  );
}
