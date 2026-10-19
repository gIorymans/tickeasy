"use client";

import { useTranslations } from "next-intl";
import { createContext, use, type ReactNode } from "react";
import { useFormContext, type FieldError } from "react-hook-form";
import type {
  ApplicationFormValues,
  ApplicationIssueKey,
  StepFieldKey,
} from "@/lib/organizer/application-form";

interface ApplicationFormContextValue {
  /** Fields the applicant may not change: all but the requested ones while NEEDS_INFO. */
  lockedFields: ReadonlySet<StepFieldKey> | null;
  /** Admin notes per field the admin asked to correct, verbatim (rule 3.4). */
  corrections: ReadonlyMap<StepFieldKey, string>;
  /** Saves the draft shortly after the applicant leaves a field. */
  scheduleSave: () => void;
}

const ApplicationFormContext = createContext<ApplicationFormContextValue | null>(null);

export function ApplicationFormProvider({
  value,
  children,
}: {
  value: ApplicationFormContextValue;
  children: ReactNode;
}) {
  return <ApplicationFormContext value={value}>{children}</ApplicationFormContext>;
}

export function useApplicationFormContext(): ApplicationFormContextValue {
  const value = use(ApplicationFormContext);
  if (!value) throw new Error("useApplicationFormContext must be used inside ApplicationFormProvider");
  return value;
}

/** DOM id of a field's wrapper, the target of the "still missing" links. */
export function applicationFieldAnchor(field: StepFieldKey): string {
  return `application-field-${field}`;
}

/**
 * Shared props of one application field: translated error, admin correction note and lock.
 * @param field form key of the field
 */
export function useApplicationField(field: StepFieldKey) {
  const t = useTranslations("OrganizerRegistration");
  const { lockedFields, corrections, scheduleSave } = useApplicationFormContext();
  const {
    formState: { errors },
  } = useFormContext<ApplicationFormValues>();
  const fieldError = errors[field] as FieldError | undefined;
  const note = corrections.get(field);

  return {
    anchorId: applicationFieldAnchor(field),
    // Schema messages are issue keys (see application-form.ts).
    error: fieldError?.message ? t(`errors.${fieldError.message as ApplicationIssueKey}`) : null,
    isLocked: lockedFields?.has(field) ?? false,
    notice: note ? <CorrectionNote note={note} /> : undefined,
    scheduleSave,
  };
}

/** What the admin asked to change on this field, quoted as written. */
function CorrectionNote({ note }: { note: string }) {
  const t = useTranslations("OrganizerRegistration");
  return (
    <div className="bg-warning-surface p-md text-body-sm text-ink">
      <p className="text-label-md">{t("correction.noteLabel")}</p>
      <p className="break-words whitespace-pre-line">{note}</p>
    </div>
  );
}
