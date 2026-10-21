"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslations } from "next-intl";
import { useEffect, useMemo, useRef } from "react";
import { Controller, useForm, useWatch, type FieldPath } from "react-hook-form";
import { CheckboxField } from "@/components/ui/checkbox-field";
import { TextField } from "@/components/ui/form-field";
import { EMAIL_MAX_LENGTH, FULL_NAME_MAX_LENGTH } from "@/config/auth";
import {
  differsFromProfile,
  isRecipientIssueKey,
  recipientFormSchema,
  type RecipientFormValues,
  type RecipientIssueKey,
} from "@/lib/booking/recipient-form";
import { ID_CARD_NUMBER_LENGTH } from "@/lib/validation/contact-patterns";
import type { Account } from "@/types/account";
import type { RecipientField } from "@/types/checkout";

/** Form field of each field the gateway may report, with the issue shown for a bad format. */
const SERVER_FIELD_ISSUES: Record<RecipientField, { field: FieldPath<RecipientFormValues>; issue: RecipientIssueKey }> = {
  full_name: { field: "fullName", issue: "fullNameTooLong" },
  email: { field: "email", issue: "emailFormat" },
  phone: { field: "phone", issue: "phoneFormat" },
  id_card_number: { field: "idCardNumber", issue: "idCardFormat" },
};

const ISSUE_VALUES: Partial<Record<RecipientIssueKey, Record<string, number>>> = {
  fullNameTooLong: { max: FULL_NAME_MAX_LENGTH },
  idCardFormat: { length: ID_CARD_NUMBER_LENGTH },
};

interface RecipientFormProps {
  formId: string;
  /** Signed-in account, to offer copying a changed name or phone into the profile. */
  account: Account | null;
  defaultValues: RecipientFormValues;
  /** The event's `is_identity_check_required`: shows the CCCD field. */
  requiresIdCard: boolean;
  isSubmitting: boolean;
  /** Fields whose format the gateway rejected on the last "Tiếp tục". */
  serverInvalidFields: RecipientField[] | null;
  onSubmit: (values: RecipientFormValues) => void;
  /** The buyer edited a field: an earlier "Tiếp tục" failure no longer applies. */
  onEdit: () => void;
}

/**
 * "Thông tin người nhận vé": name, email and phone prefilled from the profile and editable; email
 * and phone are required (account-authorization-business 2.2). The CCCD number only appears when
 * the event requires strict identity control. Errors show under each field with how to fix them.
 * The submit button lives in the order summary and points at this form by id.
 */
export function RecipientForm({
  formId,
  account,
  defaultValues,
  requiresIdCard,
  isSubmitting,
  serverInvalidFields,
  onSubmit,
  onEdit,
}: RecipientFormProps) {
  const t = useTranslations("Booking.recipient");
  const schema = useMemo(() => recipientFormSchema(requiresIdCard), [requiresIdCard]);
  const updateProfileRef = useRef<HTMLInputElement | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors },
  } = useForm<RecipientFormValues>({ resolver: zodResolver(schema), defaultValues, mode: "onTouched" });
  const [fullName, phone] = useWatch({ control, name: ["fullName", "phone"] });
  const canUpdateProfile = differsFromProfile({ fullName, phone }, account);

  // Nothing left to copy into the profile: drop a tick given earlier.
  useEffect(() => {
    if (!canUpdateProfile) setValue("updateProfile", false);
  }, [canUpdateProfile, setValue]);

  // The gateway checks the formats again; its refusals land on the matching fields.
  useEffect(() => {
    if (!serverInvalidFields) return;
    serverInvalidFields.forEach((field, index) => {
      const target = SERVER_FIELD_ISSUES[field];
      setError(target.field, { type: "server", message: target.issue }, { shouldFocus: index === 0 });
    });
  }, [serverInvalidFields, setError]);

  const issueText = (message: string | undefined) =>
    isRecipientIssueKey(message) ? t(`errors.${message}`, ISSUE_VALUES[message] ?? {}) : null;

  const field = <K extends Exclude<FieldPath<RecipientFormValues>, "updateProfile">>(name: K) =>
    register(name, { onChange: onEdit });

  return (
    <section aria-labelledby="recipient-heading" className="flex flex-col gap-md">
      <div className="flex flex-col gap-xs">
        <h2 id="recipient-heading" className="text-headline-sm text-ink">
          {t("heading")}
        </h2>
        <p className="text-body-sm text-ink-muted">{t("intro")}</p>
      </div>
      <form
        id={formId}
        noValidate
        onSubmit={handleSubmit(onSubmit)}
        // Focusing the first invalid field scrolls it clear of the header and the hold timer.
        className="-mx-margin-mobile flex flex-col gap-xl bg-surface p-lg md:mx-0 md:p-xl [&_input]:scroll-mt-[calc(var(--spacing-4xl)+56px+var(--spacing-3xl))]"
      >
        <TextField
          label={t("fullName")}
          optionalText={t("optional")}
          autoComplete="name"
          maxLength={FULL_NAME_MAX_LENGTH}
          error={issueText(errors.fullName?.message)}
          disabled={isSubmitting}
          {...field("fullName")}
        />
        <TextField
          label={t("email")}
          type="email"
          autoComplete="email"
          inputMode="email"
          maxLength={EMAIL_MAX_LENGTH}
          helper={t("emailHelper")}
          error={issueText(errors.email?.message)}
          disabled={isSubmitting}
          aria-required
          {...field("email")}
        />
        <TextField
          label={t("phone")}
          type="tel"
          autoComplete="tel-national"
          inputMode="tel"
          helper={t("phoneHelper")}
          error={issueText(errors.phone?.message)}
          disabled={isSubmitting}
          aria-required
          {...field("phone")}
        />
        {requiresIdCard && (
          <TextField
            label={t("idCard")}
            inputMode="numeric"
            autoComplete="off"
            maxLength={ID_CARD_NUMBER_LENGTH}
            helper={t("idCardHelper")}
            error={issueText(errors.idCardNumber?.message)}
            disabled={isSubmitting}
            aria-required
            {...field("idCardNumber")}
          />
        )}
        {canUpdateProfile && (
          <Controller
            control={control}
            name="updateProfile"
            render={({ field: checkbox }) => {
              checkbox.ref({ focus: () => updateProfileRef.current?.focus() });
              return (
                <CheckboxField
                  name="updateProfile"
                  isSelected={checkbox.value}
                  onChange={(selected) => {
                    checkbox.onChange(selected);
                    onEdit();
                  }}
                  inputRef={updateProfileRef}
                  isDisabled={isSubmitting}
                  helper={t("updateProfileHelper")}
                >
                  {t("updateProfile")}
                </CheckboxField>
              );
            }}
          />
        )}
      </form>
    </section>
  );
}
