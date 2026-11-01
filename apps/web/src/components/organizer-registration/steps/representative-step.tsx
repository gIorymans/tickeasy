"use client";

import { useTranslations } from "next-intl";
import { useFormContext, useWatch } from "react-hook-form";
import type { ApplicationFormValues } from "@/lib/organizer/application-form";
import { ApplicationTextField } from "../application-text-field";
import { DocumentField } from "../document-field";
import { StepSection } from "./step-section";

/**
 * Step 2: the representative (the applicant for an individual, the legal representative with
 * both CCCD sides for a company) and the verified contact details (rule 3.1).
 */
export function RepresentativeStep() {
  const t = useTranslations("OrganizerRegistration");
  const { control } = useFormContext<ApplicationFormValues>();
  const orgType = useWatch({ control, name: "orgType" });

  return (
    <>
      <StepSection
        title={t("representative.title")}
        description={
          orgType === "INDIVIDUAL"
            ? t("representative.individualDescription")
            : t("representative.businessDescription")
        }
      >
        <ApplicationTextField field="representativeName" autoComplete="name" />
        <ApplicationTextField
          field="representativeIdNumber"
          inputMode="numeric"
          maxLength={12}
          helper={t("representative.idNumberHelper")}
        />
        {orgType === "BUSINESS" && (
          <>
            <DocumentField field="idCardFront" label={t("fields.idCardFront")} rule="photo" />
            <DocumentField field="idCardBack" label={t("fields.idCardBack")} rule="photo" />
          </>
        )}
      </StepSection>

      <StepSection title={t("representative.contactTitle")} description={t("representative.contactDescription")}>
        <ApplicationTextField field="address" autoComplete="street-address" />
        <ApplicationTextField field="cityCode" autoComplete="address-level1" />
        <ApplicationTextField field="contactEmail" type="email" autoComplete="email" />
        <ApplicationTextField field="phone" type="tel" autoComplete="tel" />
      </StepSection>
    </>
  );
}
