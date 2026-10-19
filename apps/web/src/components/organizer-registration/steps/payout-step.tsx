"use client";

import { useTranslations } from "next-intl";
import { useController, useFormContext, useWatch } from "react-hook-form";
import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";
import { SelectField } from "@/components/ui/select-field";
import { useBanks } from "@/hooks/use-organizer-application";
import type { ApplicationFormValues } from "@/lib/organizer/application-form";
import { namesMatch } from "@/lib/organizer/name-match";
import { useApplicationField } from "../application-form-context";
import { ApplicationTextField } from "../application-text-field";
import { StepSection } from "./step-section";

/** Step 3: payout account; the holder name must match the legal name (rule 3.2, criterion 3). */
export function PayoutStep() {
  const t = useTranslations("OrganizerRegistration");
  const { control } = useFormContext<ApplicationFormValues>();
  const [legalName, holder] = useWatch({ control, name: ["legalName", "bankAccountHolder"] });
  const showMismatch = holder.trim() !== "" && legalName.trim() !== "" && !namesMatch(holder, legalName);

  return (
    <StepSection title={t("payout.title")} description={t("payout.description")}>
      <BankField />
      <ApplicationTextField
        field="bankAccountNumber"
        inputMode="numeric"
        autoComplete="off"
        inputClassName="font-mono"
      />
      <ApplicationTextField
        field="bankAccountHolder"
        autoComplete="off"
        helper={t("payout.holderHelper", { legalName: legalName.trim() || t("payout.legalNameMissing") })}
      />
      {showMismatch && (
        <p className="bg-warning-surface p-md text-body-sm text-ink">{t("payout.holderMismatch")}</p>
      )}
    </StepSection>
  );
}

function BankField() {
  const t = useTranslations("OrganizerRegistration");
  const { control } = useFormContext<ApplicationFormValues>();
  const { field } = useController({ control, name: "bankCode" });
  const { anchorId, error, isLocked, notice, scheduleSave } = useApplicationField("bankCode");
  const banks = useBanks();

  if (banks.isError) {
    return (
      <InlineError
        message={t("payout.banksFailed")}
        action={
          <Button variant="secondary" size="compact" onClick={() => void banks.refetch()}>
            {t("retry")}
          </Button>
        }
      />
    );
  }

  return (
    <div id={anchorId} className="flex flex-col gap-xs">
      {notice}
      <SelectField
        label={t("fields.bankCode")}
        placeholder={banks.isPending ? t("payout.banksLoading") : t("payout.bankPlaceholder")}
        options={(banks.data ?? []).map((bank) => ({ id: bank.code, label: bank.name }))}
        value={field.value}
        onChange={(code) => {
          field.onChange(code);
          scheduleSave();
        }}
        onBlur={field.onBlur}
        errorMessage={error}
        isDisabled={isLocked || banks.isPending}
        size="compact"
      />
    </div>
  );
}
