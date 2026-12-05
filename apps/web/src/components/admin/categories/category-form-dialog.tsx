"use client";

import { useTranslations } from "next-intl";
import { useId, useRef, useState, type FormEvent } from "react";
import { Dialog, Heading, Modal, ModalOverlay } from "react-aria-components";
import { ADMIN_CONTROL_HEIGHT_CLASS, adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { ADMIN_OVERLAY_ROOT_CLASS } from "@/components/admin/ui/admin-overlay";
import {
  CategoryValidationError,
  trimCategoryInput,
  validateCategoryInput,
  type CategoryFormErrors,
} from "@/lib/admin/category-form";
import { SLUG_MAX_LENGTH, SLUG_PATTERN, toSlug } from "@/lib/admin/slug";
import { cn } from "@/lib/cn";
import type { AdminCategoryDto, AdminCategoryInput } from "@/types/admin";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

interface CategoryFormDialogProps {
  /** Category being edited; null to create one. */
  category: AdminCategoryDto | null;
  /** Every category, to check the slug is not used yet. */
  categories: readonly AdminCategoryDto[];
  onClose: () => void;
  /** Saves the input; a `CategoryValidationError` shows its field errors in the form. */
  onSubmit: (input: AdminCategoryInput) => Promise<void>;
}

/**
 * Create and edit form of TASK 15.2: Vietnamese and English names are required; the slug follows
 * the Vietnamese name until the admin edits it, and is checked for format and duplicates as typed.
 */
export function CategoryFormDialog({ category, categories, onClose, onSubmit }: CategoryFormDialogProps) {
  const t = useTranslations("AdminCategories.form");
  const isEdit = category !== null;
  const [values, setValues] = useState<AdminCategoryInput>({
    name_vi: category?.name.vi ?? "",
    name_en: category?.name.en ?? "",
    slug: category?.slug ?? "",
  });
  // A new category's slug follows the name until the admin types in the slug field.
  const [slugTouched, setSlugTouched] = useState(isEdit);
  const [showErrors, setShowErrors] = useState(false);
  const [serverErrors, setServerErrors] = useState<CategoryFormErrors>({});
  const [phase, setPhase] = useState<"idle" | "pending" | "failed">("idle");
  const [failure, setFailure] = useState("");
  const describeError = useAdminErrorMessage();
  const isRunning = useRef(false);
  const ids = { vi: useId(), en: useId(), slug: useId() };

  const isSlugTaken = (slug: string) => categories.some((item) => item.slug === slug && item.id !== category?.id);
  const clientErrors = validateCategoryInput(values, isSlugTaken);
  const errors: CategoryFormErrors = { ...(showErrors ? clientErrors : {}), ...serverErrors };
  // Duplicate and format errors of the slug show while typing, before the first submit.
  if (!showErrors && values.slug && clientErrors.slug && clientErrors.slug !== "slugRequired") {
    errors.slug = clientErrors.slug;
  }
  const isPending = phase === "pending";
  const slugChanged = isEdit && trimCategoryInput(values).slug !== category.slug;
  // The example link shows the typed slug only once it is a valid one.
  const slugHelp = t("slugHelp", { slug: SLUG_PATTERN.test(values.slug.trim()) ? values.slug.trim() : "am-nhac" });

  const update = (field: keyof AdminCategoryInput, value: string) => {
    // Delete the key: an `undefined` value would hide the client error when the two are merged.
    setServerErrors((current) => {
      const next = { ...current };
      delete next[field];
      return next;
    });
    setValues((current) => {
      const next = { ...current, [field]: value };
      if (field === "name_vi" && !slugTouched) next.slug = toSlug(value);
      return next;
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isRunning.current) return;
    setShowErrors(true);
    if (Object.keys(clientErrors).length > 0) return;
    isRunning.current = true;
    setPhase("pending");
    try {
      await onSubmit(trimCategoryInput(values));
      isRunning.current = false;
      onClose();
    } catch (error) {
      isRunning.current = false;
      if (error instanceof CategoryValidationError) {
        setServerErrors(error.errors);
        setPhase("idle");
      } else {
        setFailure(describeError(error, t("failed")));
        setPhase("failed");
      }
    }
  };

  const field = (
    key: keyof AdminCategoryInput,
    id: string,
    label: string,
    extra: { help?: string; maxLength: number; mono?: boolean; onInput?: () => void },
  ) => {
    const error = errors[key];
    const helpId = `${id}-help`;
    const errorId = `${id}-error`;
    return (
      <div className="flex flex-col gap-admin-xs">
        <label htmlFor={id} className="text-admin-label-md text-admin-ink-muted">
          {label}
        </label>
        <input
          id={id}
          value={values[key]}
          maxLength={extra.maxLength}
          disabled={isPending}
          onChange={(event) => {
            extra.onInput?.();
            update(key, event.target.value);
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={cn(extra.help && helpId, error && errorId) || undefined}
          autoComplete="off"
          spellCheck={key !== "slug"}
          className={cn(
            "w-full rounded-admin-sm border bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info max-md:text-[16px]",
            ADMIN_CONTROL_HEIGHT_CLASS,
            extra.mono && "font-admin-mono",
            error ? "border-admin-danger" : "border-admin-border-strong",
          )}
        />
        {extra.help && (
          <p id={helpId} className="text-admin-body-sm text-admin-ink-muted">
            {extra.help}
          </p>
        )}
        {error && (
          <p id={errorId} className="text-admin-body-sm text-admin-danger">
            {t(`errors.${error}`)}
          </p>
        )}
      </div>
    );
  };

  return (
    <ModalOverlay
      isOpen
      onOpenChange={(open) => {
        if (!open && !isPending) onClose();
      }}
      isDismissable={!isPending}
      className={cn(
        ADMIN_OVERLAY_ROOT_CLASS,
        "fixed inset-0 z-50 flex items-center justify-center bg-admin-ink/40 p-admin-lg data-[entering]:animate-admin-fade-in",
      )}
    >
      <Modal className="flex max-h-full w-full flex-col overflow-y-auto rounded-admin-md bg-admin-surface p-admin-xl shadow-admin-overlay outline-none md:w-[520px]">
        <Dialog className="outline-none">
          <form noValidate onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-admin-lg">
            <Heading slot="title" className="text-admin-title-sm break-words text-admin-ink">
              {isEdit ? t("editTitle", { name: category.name.vi }) : t("createTitle")}
            </Heading>
            {field("name_vi", ids.vi, t("nameVi"), { maxLength: 60 })}
            {field("name_en", ids.en, t("nameEn"), { maxLength: 60 })}
            {field("slug", ids.slug, t("slug"), {
              maxLength: SLUG_MAX_LENGTH,
              mono: true,
              onInput: () => setSlugTouched(true),
              help: slugTouched ? slugHelp : `${t("slugAuto")} ${slugHelp}`,
            })}
            {slugChanged && <AdminNotice tone="warning" message={t("slugChangeWarning", { slug: category.slug })} />}
            {phase === "failed" && <AdminNotice tone="danger" message={failure} />}
            <div className="flex flex-wrap justify-between gap-admin-sm pt-admin-sm">
              <button
                type="button"
                onClick={onClose}
                disabled={isPending}
                className={adminButtonVariants({ variant: "secondary" })}
              >
                {t("cancel")}
              </button>
              <button type="submit" disabled={isPending} className={adminButtonVariants({ variant: "primary" })}>
                {isPending ? t("saving") : isEdit ? t("save") : t("create")}
              </button>
            </div>
          </form>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
