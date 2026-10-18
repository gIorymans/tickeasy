"use client";

import { useFormatter, useTranslations } from "next-intl";
import { useFormContext, useWatch } from "react-hook-form";
import { DESCRIPTION_MAX_LENGTH, type ApplicationFormValues } from "@/lib/organizer/application-form";
import { ApplicationTextArea, ApplicationTextField } from "../application-text-field";
import { DocumentField } from "../document-field";
import { StepSection } from "./step-section";

/** Step 4: how buyers see the organizer; only the display name is required (rule 3.1). */
export function DisplayStep() {
  const t = useTranslations("OrganizerRegistration");
  const format = useFormatter();
  const { control } = useFormContext<ApplicationFormValues>();
  const description = useWatch({ control, name: "description" });

  return (
    <StepSection title={t("display.title")} description={t("display.description")}>
      <ApplicationTextField field="displayName" helper={t("display.displayNameHelper")} />
      <DocumentField
        field="logo"
        label={t("fields.logo")}
        rule="logo"
        recommendation={t("display.logoRecommendation")}
        isOptional
      />
      <ApplicationTextArea
        field="description"
        isOptional
        maxLength={DESCRIPTION_MAX_LENGTH}
        helper={t("display.descriptionCount", {
          count: format.number(description.length),
          max: format.number(DESCRIPTION_MAX_LENGTH),
        })}
      />
    </StepSection>
  );
}
