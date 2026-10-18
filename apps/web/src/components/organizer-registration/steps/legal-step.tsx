"use client";

import { useTranslations } from "next-intl";
import { useController, useFormContext, useWatch } from "react-hook-form";
import { Label, Radio, RadioGroup } from "react-aria-components";
import type { ApplicationFormValues } from "@/lib/organizer/application-form";
import { cn } from "@/lib/cn";
import type { OrganizerType } from "@/types/organizer-application";
import { useApplicationField } from "../application-form-context";
import { ApplicationTextField } from "../application-text-field";
import { DocumentField } from "../document-field";
import { StepSection } from "./step-section";

const ORGANIZER_TYPES: readonly OrganizerType[] = ["INDIVIDUAL", "BUSINESS"];

/** Step 1: organizer type, legal name, tax code and the documents that type requires (rule 3.1). */
export function LegalStep() {
  const t = useTranslations("OrganizerRegistration");
  const { control } = useFormContext<ApplicationFormValues>();
  const orgType = useWatch({ control, name: "orgType" });

  return (
    <>
      <StepSection title={t("legal.typeTitle")}>
        <OrganizerTypeField />
        <ApplicationTextField
          field="legalName"
          autoComplete="organization"
          helper={orgType === "INDIVIDUAL" ? t("legal.legalNameIndividual") : t("legal.legalNameBusiness")}
        />
        <ApplicationTextField
          field="taxCode"
          inputMode="numeric"
          inputClassName="font-mono"
          helper={orgType === "INDIVIDUAL" ? t("legal.taxCodeIndividual") : t("legal.taxCodeBusiness")}
        />
      </StepSection>

      <StepSection title={t("legal.documentsTitle")} description={t("legal.documentsDescription")}>
        {orgType === "INDIVIDUAL" ? (
          <>
            <DocumentField field="idCardFront" label={t("fields.idCardFront")} rule="photo" />
            <DocumentField field="idCardBack" label={t("fields.idCardBack")} rule="photo" />
            <DocumentField field="householdLicense" label={t("fields.householdLicense")} rule="certificate" isOptional />
          </>
        ) : (
          <DocumentField field="businessLicense" label={t("fields.businessLicense")} rule="certificate" />
        )}
      </StepSection>
    </>
  );
}

function OrganizerTypeField() {
  const t = useTranslations("OrganizerRegistration");
  const { control } = useFormContext<ApplicationFormValues>();
  const { field } = useController({ control, name: "orgType" });
  const { anchorId, isLocked, notice, scheduleSave } = useApplicationField("orgType");

  return (
    <RadioGroup
      id={anchorId}
      value={field.value}
      onChange={(value) => {
        field.onChange(value as OrganizerType);
        scheduleSave();
      }}
      isDisabled={isLocked}
      className="flex flex-col gap-sm"
    >
      <Label className="text-label-md text-ink">{t("fields.orgType")}</Label>
      {notice}
      <div className="flex flex-col gap-sm md:flex-row">
        {ORGANIZER_TYPES.map((type) => (
          <Radio
            key={type}
            value={type}
            className={({ isSelected, isFocusVisible, isDisabled }) =>
              cn(
                "flex flex-1 cursor-pointer gap-md rounded-sm border bg-surface p-md",
                isSelected ? "border-ink" : "border-border-strong",
                isFocusVisible && "ring-2 ring-info",
                isDisabled && "cursor-default bg-neutral",
              )
            }
          >
            {({ isSelected }) => (
              <>
                <span
                  aria-hidden
                  className={cn(
                    "mt-[2px] inline-flex size-lg shrink-0 items-center justify-center rounded-full border",
                    isSelected ? "border-ink" : "border-border-strong",
                  )}
                >
                  {isSelected && <span className="size-sm rounded-full bg-ink" />}
                </span>
                <span className="flex flex-col gap-xs">
                  <span className="text-label-md text-ink">{t(`orgType.${type}.label`)}</span>
                  <span className="text-body-sm text-ink-subtle">{t(`orgType.${type}.description`)}</span>
                </span>
              </>
            )}
          </Radio>
        ))}
      </div>
    </RadioGroup>
  );
}
