"use client";

import { useTranslations } from "next-intl";
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ADMIN_CONTROL_HEIGHT_CLASS, adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { Link } from "@/i18n/navigation";
import {
  normalizePromotionCode,
  PromotionValidationError,
  validatePromotionInput,
  type PromotionFormErrors,
} from "@/lib/admin/promotion-form";
import { fromVenueDateTimeInput, toVenueDateTimeInput } from "@/lib/admin/venue-datetime";
import { cn } from "@/lib/cn";
import type { PromotionDiscountType, PromotionDto, PromotionInput, PromotionScopeType } from "@/types/admin";
import { PromotionScopeField } from "./promotion-scope-field";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

/** Text the admin types; numbers stay strings until submit so partial input is kept. */
interface FormValues {
  code: string;
  discount_type: PromotionDiscountType;
  discount_value: string;
  max_discount: string;
  scope_type: PromotionScopeType;
  scope_target_ids: string[];
  valid_from: string;
  valid_until: string;
  max_usage: string;
  per_account_limit: string;
  min_order_value: string;
}

function initialValues(promotion: PromotionDto | null): FormValues {
  if (!promotion) {
    return {
      code: "",
      discount_type: "PERCENTAGE",
      discount_value: "",
      max_discount: "",
      scope_type: "ALL",
      scope_target_ids: [],
      valid_from: "",
      valid_until: "",
      max_usage: "",
      per_account_limit: "1",
      min_order_value: "0",
    };
  }
  return {
    code: promotion.code,
    discount_type: promotion.discount_type,
    discount_value: String(promotion.discount_value),
    max_discount: promotion.max_discount === null ? "" : String(promotion.max_discount),
    scope_type: promotion.scope_type,
    scope_target_ids: promotion.scope_targets.map((target) => target.id),
    valid_from: toVenueDateTimeInput(promotion.valid_from),
    valid_until: toVenueDateTimeInput(promotion.valid_until),
    max_usage: String(promotion.max_usage),
    per_account_limit: String(promotion.per_account_limit),
    min_order_value: String(promotion.min_order_value),
  };
}

const toNumber = (value: string): number | null => (value.trim() === "" ? null : Number(value));

function toInput(values: FormValues): PromotionInput {
  return {
    code: normalizePromotionCode(values.code),
    discount_type: values.discount_type,
    discount_value: toNumber(values.discount_value),
    max_discount: values.discount_type === "PERCENTAGE" ? toNumber(values.max_discount) : null,
    scope_type: values.scope_type,
    scope_target_ids: values.scope_type === "ALL" ? [] : values.scope_target_ids,
    valid_from: fromVenueDateTimeInput(values.valid_from),
    valid_until: fromVenueDateTimeInput(values.valid_until),
    max_usage: toNumber(values.max_usage),
    per_account_limit: toNumber(values.per_account_limit),
    min_order_value: toNumber(values.min_order_value),
  };
}

interface PromotionFormProps {
  /** Voucher being edited; null to create one. */
  promotion: PromotionDto | null;
  cancelHref: string;
  /** Saves; a `PromotionValidationError` shows its field errors in the form. */
  onSubmit: (input: PromotionInput, publish: boolean) => Promise<void>;
}

const INPUT_CLASS =
  "w-full rounded-admin-sm border bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info disabled:bg-admin-surface-sunken disabled:text-admin-ink-muted max-md:text-[16px]";

/**
 * Create and edit form of TASK 17.2. A new code or a draft is saved as a draft or published; a
 * published code keeps its code and must end in the future. Errors show under each field after
 * the first submit, and focus moves to the first one.
 */
export function PromotionForm({ promotion, cancelHref, onSubmit }: PromotionFormProps) {
  const t = useTranslations("AdminPromotionForm");
  const tTypes = useTranslations("AdminPromotions.types");
  const { formatMoney } = useAdminFormatters();
  const [values, setValues] = useState<FormValues>(() => initialValues(promotion));
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<PromotionFormErrors>({});
  const [phase, setPhase] = useState<"idle" | "pending" | "failed">("idle");
  const [failure, setFailure] = useState("");
  const describeError = useAdminErrorMessage();
  const [publishIntent, setPublishIntent] = useState(false);
  // Fixed while the form is open for the live checks; submitting checks again with the real time.
  const [openedAtMs] = useState(() => Date.now());
  const isRunning = useRef(false);
  const idPrefix = useId();
  const id = (field: string) => `${idPrefix}-${field}`;

  const isPublished = promotion !== null && promotion.status !== "DRAFT";
  const usedCount = promotion?.used_count ?? 0;
  const isPending = phase === "pending";
  const clientErrors = validatePromotionInput(toInput(values), {
    isCodeTaken: () => false,
    usedCount,
    nowMs: publishIntent || isPublished ? openedAtMs : undefined,
  });
  const errors: PromotionFormErrors = { ...(showErrors ? clientErrors : {}), ...serverErrors };
  const errorCount = Object.keys(errors).length;

  const set = <K extends keyof FormValues>(field: K, value: FormValues[K]) => {
    setServerErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
    setValues((current) => ({ ...current, [field]: value }));
  };

  const submit = async (publish: boolean) => {
    if (isRunning.current) return;
    setPublishIntent(publish);
    setShowErrors(true);
    const input = toInput(values);
    const found = validatePromotionInput(input, {
      isCodeTaken: () => false,
      usedCount,
      nowMs: publish || isPublished ? Date.now() : undefined,
    });
    if (Object.keys(found).length > 0) {
      document.getElementById(id(Object.keys(found)[0]))?.focus();
      return;
    }
    isRunning.current = true;
    setPhase("pending");
    try {
      await onSubmit(input, publish);
      isRunning.current = false;
      setPhase("idle");
    } catch (error) {
      isRunning.current = false;
      if (error instanceof PromotionValidationError) {
        setServerErrors(error.errors);
        setPhase("idle");
        document.getElementById(id(Object.keys(error.errors)[0] ?? "code"))?.focus();
      } else {
        setFailure(describeError(error, t("failed")));
        setPhase("failed");
      }
    }
  };

  const handleFormSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    // Enter never publishes: it saves the draft, or the changes of a published code.
    void submit(false);
  };

  const field = (
    key: keyof PromotionInput,
    label: string,
    control: (props: ControlProps) => ReactNode,
    help?: string,
  ) => {
    const error = errors[key];
    const describedBy = cn(help && `${id(key)}-help`, error && `${id(key)}-error`) || undefined;
    return (
      <div key={key} className="flex min-w-0 flex-col gap-admin-xs">
        <label htmlFor={id(key)} className="text-admin-label-md text-admin-ink-muted">
          {label}
        </label>
        {control({ id: id(key), invalid: Boolean(error), describedBy })}
        {help && (
          <p id={`${id(key)}-help`} className="text-admin-body-sm text-admin-ink-muted">
            {help}
          </p>
        )}
        {error && (
          <p id={`${id(key)}-error`} className="text-admin-body-sm text-admin-danger">
            {t(`errors.${error}`)}
          </p>
        )}
      </div>
    );
  };

  /** Control of a whole-number field, passed to `field`. */
  const numberInput = (
    key: "discount_value" | "max_discount" | "max_usage" | "per_account_limit" | "min_order_value",
    props: ControlProps,
  ) => <WholeNumberInput {...props} value={values[key]} disabled={isPending} onChange={(value) => set(key, value)} />;

  const amountHint = (value: string) => (value && Number(value) > 0 ? formatMoney(Number(value)) : undefined);

  return (
    <form noValidate onSubmit={handleFormSubmit} className="flex max-w-admin-form-max flex-col gap-admin-xl">
      <AdminNotice tone="info" message={`${t("sponsorNote")}. ${t("sponsorDetail")}`} />

      <section className="flex flex-col gap-admin-lg rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
        <h2 className="text-admin-title-sm text-admin-ink">{t("sections.code")}</h2>
        {field(
          "code",
          t("code"),
          ({ id: inputId, invalid, describedBy }) => (
            <input
              id={inputId}
              value={values.code}
              disabled={isPending || isPublished}
              maxLength={30}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => set("code", event.target.value.toUpperCase().replace(/\s/g, ""))}
              aria-invalid={invalid || undefined}
              aria-describedby={describedBy}
              className={cn(INPUT_CLASS, ADMIN_CONTROL_HEIGHT_CLASS, "font-admin-mono md:max-w-[20rem]", invalid ? "border-admin-danger" : "border-admin-border-strong")}
            />
          ),
          isPublished ? t("codeLockedHelp") : t("codeHelp"),
        )}

        <fieldset className="flex flex-col gap-admin-xs">
          <legend className="mb-admin-xs text-admin-label-md text-admin-ink-muted">{t("discountType")}</legend>
          <div className="flex flex-wrap gap-x-admin-lg gap-y-admin-xs">
            {(["PERCENTAGE", "FIXED_AMOUNT"] as const).map((type) => (
              <label
                key={type}
                className="flex min-h-admin-control cursor-pointer items-center gap-admin-sm text-admin-body-md text-admin-ink max-md:min-h-admin-tap-min"
              >
                <input
                  type="radio"
                  name="discount-type"
                  value={type}
                  checked={values.discount_type === type}
                  disabled={isPending}
                  onChange={() => set("discount_type", type)}
                  className="size-admin-lg accent-admin-ink"
                />
                {tTypes(type)}
              </label>
            ))}
          </div>
        </fieldset>

        <div className="grid gap-admin-lg sm:grid-cols-2">
          {field(
            "discount_value",
            values.discount_type === "PERCENTAGE" ? t("discountValuePercent") : t("discountValueAmount"),
            (props) => numberInput("discount_value", props),
            values.discount_type === "FIXED_AMOUNT" ? amountHint(values.discount_value) : undefined,
          )}
          {values.discount_type === "PERCENTAGE" &&
            field(
              "max_discount",
              t("maxDiscount"),
              (props) => numberInput("max_discount", props),
              amountHint(values.max_discount) ? `${amountHint(values.max_discount)}. ${t("maxDiscountHelp")}` : t("maxDiscountHelp"),
            )}
        </div>
      </section>

      <section className="flex flex-col gap-admin-lg rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
        <h2 className="text-admin-title-sm text-admin-ink">{t("sections.scope")}</h2>
        <PromotionScopeField
          scopeType={values.scope_type}
          targetIds={values.scope_target_ids}
          disabled={isPending}
          error={errors.scope_target_ids ? t(`errors.${errors.scope_target_ids}`) : null}
          errorId={id("scope_target_ids")}
          onChange={(scopeType, targetIds) => {
            set("scope_type", scopeType);
            set("scope_target_ids", targetIds);
          }}
        />
      </section>

      <section className="flex flex-col gap-admin-lg rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
        <h2 className="text-admin-title-sm text-admin-ink">{t("sections.conditions")}</h2>
        <div className="grid gap-admin-lg sm:grid-cols-2">
          {(["valid_from", "valid_until"] as const).map((key) =>
            field(key, key === "valid_from" ? t("validFrom") : t("validUntil"), ({ id: inputId, invalid, describedBy }) => (
              <input
                id={inputId}
                type="datetime-local"
                value={values[key]}
                disabled={isPending}
                onChange={(event) => set(key, event.target.value)}
                aria-invalid={invalid || undefined}
                aria-describedby={describedBy}
                className={cn(INPUT_CLASS, ADMIN_CONTROL_HEIGHT_CLASS, invalid ? "border-admin-danger" : "border-admin-border-strong")}
              />
            )),
          )}
          {field("max_usage", t("maxUsage"), (props) => numberInput("max_usage", props), usedCount > 0 ? t("maxUsageHelp", { used: usedCount }) : undefined)}
          {field("per_account_limit", t("perAccountLimit"), (props) => numberInput("per_account_limit", props))}
          {field(
            "min_order_value",
            t("minOrderValue"),
            (props) => numberInput("min_order_value", props),
            amountHint(values.min_order_value) ? `${amountHint(values.min_order_value)}. ${t("minOrderValueHelp")}` : t("minOrderValueHelp"),
          )}
        </div>
      </section>

      {phase === "failed" && <AdminNotice tone="danger" message={failure} />}
      {showErrors && errorCount > 0 && (
        <p role="alert" className="text-admin-body-md text-admin-danger">
          {t("errorSummary", { count: errorCount })}
        </p>
      )}

      <div className="flex flex-wrap justify-between gap-admin-sm">
        <Link href={cancelHref} className={adminButtonVariants({ variant: "secondary" })}>
          {t("cancel")}
        </Link>
        <div className="flex flex-wrap gap-admin-sm">
          {isPublished ? (
            <button type="button" onClick={() => void submit(false)} disabled={isPending} className={adminButtonVariants({ variant: "primary" })}>
              {isPending ? t("saving") : t("save")}
            </button>
          ) : (
            <>
              <button type="button" onClick={() => void submit(false)} disabled={isPending} className={adminButtonVariants({ variant: "secondary" })}>
                {isPending && !publishIntent ? t("saving") : t("saveDraft")}
              </button>
              <button type="button" onClick={() => void submit(true)} disabled={isPending} className={adminButtonVariants({ variant: "primary" })}>
                {isPending && publishIntent ? t("saving") : t("publish")}
              </button>
            </>
          )}
        </div>
      </div>
    </form>
  );
}

interface ControlProps {
  id: string;
  invalid: boolean;
  describedBy: string | undefined;
}

interface WholeNumberInputProps extends ControlProps {
  value: string;
  disabled: boolean;
  onChange: (value: string) => void;
}

/** Text input that keeps digits only: VND amounts and counts are whole numbers. */
function WholeNumberInput({ id, invalid, describedBy, value, disabled, onChange }: WholeNumberInputProps) {
  return (
    <input
      id={id}
      inputMode="numeric"
      value={value}
      disabled={disabled}
      onChange={(event) => onChange(event.target.value.replace(/\D/g, ""))}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className={cn(INPUT_CLASS, ADMIN_CONTROL_HEIGHT_CLASS, "text-admin-number-md", invalid ? "border-admin-danger" : "border-admin-border-strong")}
    />
  );
}
