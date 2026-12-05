"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { FormProvider, useForm, useWatch } from "react-hook-form";
import { Stepper } from "@/components/organization/ui/stepper";
import { Button } from "@/components/ui/button";
import { ROUTES } from "@/config/routes";
import { useOrganizerContract, useApplicationAutosave, useSubmitApplication } from "@/hooks/use-organizer-application";
import { useRouter } from "@/i18n/navigation";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import {
  APPLICATION_STEPS,
  applicationFormSchema,
  getFieldStep,
  getLockedFields,
  getStepIssues,
  type ApplicationFormValues,
  type StepFieldKey,
  type StepIssue,
} from "@/lib/organizer/application-form";
import type { OrganizerApplication } from "@/types/organizer-application";
import { ApplicationFormProvider, applicationFieldAnchor } from "./application-form-context";
import { AutosaveStatus } from "./autosave-status";
import { StepIssueList } from "./step-issue-list";
import { ContractStep } from "./steps/contract-step";
import { DisplayStep } from "./steps/display-step";
import { LegalStep } from "./steps/legal-step";
import { PayoutStep } from "./steps/payout-step";
import { RepresentativeStep } from "./steps/representative-step";

const STEP_COMPONENTS = {
  legal: LegalStep,
  representative: RepresentativeStep,
  payout: PayoutStep,
  display: DisplayStep,
  contract: ContractStep,
} as const;

const LAST_STEP_INDEX = APPLICATION_STEPS.length - 1;

/** Scrolls to a field and focuses its first control. */
function focusField(field: StepFieldKey) {
  const wrapper = document.getElementById(applicationFieldAnchor(field));
  wrapper?.scrollIntoView({ block: "center" });
  wrapper?.querySelector<HTMLElement>("input, textarea, button, [tabindex]")?.focus({ preventScroll: true });
}

interface ApplicationWizardProps {
  /** Saved draft or the application waiting for corrections; null for a first application. */
  application: OrganizerApplication | null;
  /** Values of a first application, prefilled from the account. */
  emptyForm: ApplicationFormValues;
}

/**
 * Five numbered steps of the organizer application (ORGANIZATION_DESIGN.md, multi-step forms).
 * One form spans all steps, so going back never loses data; the draft saves after each field.
 * While NEEDS_INFO only the fields the admin named are open and the button submits corrections.
 */
export function ApplicationWizard({ application, emptyForm }: ApplicationWizardProps) {
  const t = useTranslations("OrganizerRegistration");
  const router = useRouter();
  const isCorrection = application?.status === "NEEDS_INFO";
  const form = useForm<ApplicationFormValues>({
    resolver: zodResolver(applicationFormSchema),
    mode: "onTouched",
    defaultValues: application?.form ?? emptyForm,
  });
  const { control, getValues, setError } = form;
  const values = useWatch({ control }) as ApplicationFormValues;
  const contract = useOrganizerContract();
  const submit = useSubmitApplication();
  const autosave = useApplicationAutosave(getValues);

  const lockedFields = useMemo(() => getLockedFields(application), [application]);
  const corrections = useMemo(
    () => new Map<StepFieldKey, string>(application?.requestedCorrections.map((item) => [item.field, item.note])),
    [application],
  );
  const firstCorrectionStep = application?.requestedCorrections[0]
    ? APPLICATION_STEPS.indexOf(getFieldStep(application.requestedCorrections[0].field, application.form.orgType))
    : 0;

  const [stepIndex, setStepIndex] = useState(isCorrection ? firstCorrectionStep : 0);
  // Every step was filled before a correction request, so all of them can be reopened.
  const [furthestIndex, setFurthestIndex] = useState(isCorrection ? LAST_STEP_INDEX : 0);
  // Field to focus once its step has rendered, when an issue link opens another step.
  const pendingFocus = useRef<StepFieldKey | null>(null);
  const step = APPLICATION_STEPS[stepIndex];
  const isLastStep = stepIndex === LAST_STEP_INDEX;

  const issuesOf = useCallback(
    (index: number): StepIssue[] => {
      // A locked field cannot be changed, and Identity accepted it when the application was submitted.
      // Masked values (ID card, bank account) would otherwise fail the format rules and block a
      // correction that never touches them.
      const issues = getStepIssues(APPLICATION_STEPS[index], values).filter(
        (issue) => !lockedFields?.has(issue.field),
      );
      const contractVersion = contract.data?.version;
      if (
        APPLICATION_STEPS[index] === "contract" &&
        contractVersion &&
        values.acceptedContractVersion !== contractVersion &&
        !issues.some((item) => item.field === "acceptedContractVersion")
      ) {
        issues.push({ field: "acceptedContractVersion", key: "contractNotAccepted" });
      }
      return issues;
    },
    [values, contract.data?.version, lockedFields],
  );

  // On the last step, list what is still missing anywhere so the applicant can jump to it.
  const blockingIssues = isLastStep
    ? APPLICATION_STEPS.flatMap((_, index) => issuesOf(index))
    : issuesOf(stepIndex);

  const goToStep = (index: number) => {
    setStepIndex(index);
    setFurthestIndex((current) => Math.max(current, index));
    window.scrollTo({ top: 0 });
  };

  const goToField = (field: StepFieldKey) => {
    const index = APPLICATION_STEPS.indexOf(getFieldStep(field, values.orgType));
    if (index === stepIndex) {
      focusField(field);
      return;
    }
    pendingFocus.current = field;
    goToStep(index);
  };

  useEffect(() => {
    if (!pendingFocus.current) return;
    focusField(pendingFocus.current);
    pendingFocus.current = null;
  }, [stepIndex]);

  const handleContinue = () => {
    void autosave.saveNow().catch(() => undefined);
    goToStep(stepIndex + 1);
  };

  const handleSubmit = () => {
    autosave.cancel();
    submit.mutate(getValues(), {
      onSuccess: () => router.push(ROUTES.organizerApplication),
      onError: (error) => {
        if (!isApiError(error)) return;
        if (error.code === API_ERROR_CODES.taxCodeTaken) {
          setError("taxCode", { message: "taxCodeTaken" });
          goToField("taxCode");
        } else if (error.code === API_ERROR_CODES.phoneNotVerified) {
          setError("phone", { message: "phoneNotVerified" });
          goToField("phone");
        }
      },
    });
  };

  const apiMessage = useApiErrorMessage();
  const submitErrorMessage = (() => {
    if (!submit.error) return null;
    if (!isApiError(submit.error)) return t("submit.failed");
    switch (submit.error.code) {
      case API_ERROR_CODES.taxCodeTaken:
        return t("submit.taxCodeTaken");
      case API_ERROR_CODES.phoneNotVerified:
        return t("errors.phoneNotVerified");
      case API_ERROR_CODES.alreadyOrgMember:
        return t("submit.alreadyMember");
      case API_ERROR_CODES.applicationLocked:
        return t("submit.locked");
      default:
        return apiMessage(submit.error) ?? t("submit.failed");
    }
  })();

  const StepComponent = STEP_COMPONENTS[step];
  const stepLabels = APPLICATION_STEPS.map((key) => t(`steps.${key}`));

  return (
    <FormProvider {...form}>
      <ApplicationFormProvider value={{ lockedFields, corrections, scheduleSave: autosave.schedule }}>
        <div className="flex flex-col gap-xl">
          <Stepper
            labels={stepLabels}
            currentIndex={stepIndex}
            isDone={(index) => index <= furthestIndex && issuesOf(index).length === 0}
            onSelect={goToStep}
          />

          {/* No native submit: steps change with buttons, and Enter in a field must not submit. */}
          <form noValidate onSubmit={(event) => event.preventDefault()} className="flex flex-col gap-lg">
            <StepComponent />
          </form>

          <div className="flex flex-col gap-md">
            <div className="flex flex-wrap items-center gap-md">
              {stepIndex > 0 && (
                <Button variant="secondary" size="compact" onClick={() => goToStep(stepIndex - 1)}>
                  {t("back")}
                </Button>
              )}
              {isLastStep ? (
                <Button
                  size="compact"
                  disabled={blockingIssues.length > 0 || submit.isPending}
                  aria-describedby={blockingIssues.length > 0 ? "application-issues" : undefined}
                  onClick={handleSubmit}
                >
                  {submit.isPending
                    ? t(isCorrection ? "submit.correctionPending" : "submit.pending")
                    : t(isCorrection ? "submit.correction" : "submit.label")}
                </Button>
              ) : (
                <Button
                  size="compact"
                  disabled={blockingIssues.length > 0}
                  aria-describedby={blockingIssues.length > 0 ? "application-issues" : undefined}
                  onClick={handleContinue}
                >
                  {t("continue")}
                </Button>
              )}
              <AutosaveStatus state={autosave.state} onRetry={() => void autosave.saveNow().catch(() => undefined)} />
            </div>
            {submitErrorMessage && (
              <p role="alert" className="bg-danger-surface p-md text-body-sm text-ink">
                {submitErrorMessage}
              </p>
            )}
            {blockingIssues.length > 0 && (
              <StepIssueList
                id="application-issues"
                issues={blockingIssues}
                showStep={isLastStep}
                orgType={values.orgType}
                onSelect={goToField}
              />
            )}
          </div>
        </div>
      </ApplicationFormProvider>
    </FormProvider>
  );
}
