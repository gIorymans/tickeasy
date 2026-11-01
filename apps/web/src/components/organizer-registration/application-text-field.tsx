"use client";

import { useTranslations } from "next-intl";
import type { ComponentProps, ReactNode } from "react";
import { useFormContext } from "react-hook-form";
import { TextAreaField, TextField } from "@/components/ui/form-field";
import type { ApplicationFormValues } from "@/lib/organizer/application-form";
import { useApplicationField } from "./application-form-context";

type TextKey =
  | "legalName"
  | "taxCode"
  | "representativeName"
  | "representativeIdNumber"
  | "address"
  | "cityCode"
  | "contactEmail"
  | "phone"
  | "bankAccountNumber"
  | "bankAccountHolder"
  | "displayName"
  | "description";

type InputProps = Omit<ComponentProps<typeof TextField>, "label" | "error" | "notice" | "name">;

interface ApplicationTextFieldProps extends InputProps {
  field: TextKey;
  helper?: ReactNode;
  isOptional?: boolean;
}

/** Text input bound to one application field: label, error, admin note, lock and autosave. */
export function ApplicationTextField({ field, helper, isOptional, ...inputProps }: ApplicationTextFieldProps) {
  const t = useTranslations("OrganizerRegistration");
  const { register } = useFormContext<ApplicationFormValues>();
  const { anchorId, error, isLocked, notice, scheduleSave } = useApplicationField(field);

  return (
    <div id={anchorId}>
      <TextField
        label={t(`fields.${field}`)}
        optionalText={isOptional ? t("optional") : undefined}
        size="compact"
        helper={helper}
        error={error}
        notice={notice}
        disabled={isLocked}
        {...inputProps}
        {...register(field, { onBlur: scheduleSave })}
      />
    </div>
  );
}

interface ApplicationTextAreaProps {
  field: "description";
  helper?: ReactNode;
  isOptional?: boolean;
  maxLength?: number;
}

/** Multi-line variant of `ApplicationTextField`. */
export function ApplicationTextArea({ field, helper, isOptional, maxLength }: ApplicationTextAreaProps) {
  const t = useTranslations("OrganizerRegistration");
  const { register } = useFormContext<ApplicationFormValues>();
  const { anchorId, error, isLocked, notice, scheduleSave } = useApplicationField(field);

  return (
    <div id={anchorId}>
      <TextAreaField
        label={t(`fields.${field}`)}
        optionalText={isOptional ? t("optional") : undefined}
        helper={helper}
        error={error}
        notice={notice}
        disabled={isLocked}
        maxLength={maxLength}
        {...register(field, { onBlur: scheduleSave })}
      />
    </div>
  );
}
