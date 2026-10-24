"use client";

import { useTranslations } from "next-intl";
import { useRef, useState, type ReactNode } from "react";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminNotice } from "@/components/admin/ui/admin-notice";
import { cn } from "@/lib/cn";
import { AdminTimedNotice } from "@/components/admin/ui/admin-timed-notice";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { useSaveSystemParameters } from "@/hooks/use-admin-system-parameters";
import { SystemParameterValidationError, type SystemParameterField } from "@/lib/admin/system-parameters";
import type { SystemParameterGroup, SystemParameterGroupMetaDto, SystemParameterKey } from "@/types/admin";
import { ParameterInput } from "./parameter-input";
import { useParameterFormat } from "./use-parameter-format";
import type { ParameterGroupDraft } from "./use-parameter-group-draft";

type Feedback = { tone: "success" | "danger"; message: string; at: number } | null;

interface ParameterGroupCardProps {
  group: SystemParameterGroup;
  draft: ParameterGroupDraft;
  meta: SystemParameterGroupMetaDto;
  /** Help text per field, which may quote other fields' current values. */
  helpOf: (field: SystemParameterField) => string;
  /** Message of a cross-field error on this field, if it has one. */
  crossErrorOf?: (key: SystemParameterKey) => string | undefined;
  /** Fields drawn by the group itself (e.g. the sandbox fee block); the rest are listed in order. */
  renderExtra?: (renderField: (field: SystemParameterField) => ReactNode) => ReactNode;
  /** Keys drawn by `renderExtra` instead of the plain list. */
  extraKeys?: readonly SystemParameterKey[];
}

/**
 * One group of the configuration page (ADMIN_DESIGN.md page type 4): title, what a change does,
 * its fields, then the fixed "applies from now on" sentence, the last update and its own Save.
 */
export function ParameterGroupCard({ group, draft, meta, helpOf, crossErrorOf, renderExtra, extraKeys = [] }: ParameterGroupCardProps) {
  const t = useTranslations("AdminSystemParameters");
  const { formatDateTime } = useAdminFormatters();
  const save = useSaveSystemParameters();
  const formatValue = useParameterFormat();
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [showInvalid, setShowInvalid] = useState(false);
  /** Values are read-only until "Chỉnh sửa"; saving or cancelling returns to reading. */
  const [isEditing, setIsEditing] = useState(false);
  const isRunning = useRef(false);
  const errorCount = Object.keys(draft.errors).length;
  const headingId = `parameter-group-${group}`;

  const handleSave = async () => {
    if (isRunning.current || !draft.isDirty) return;
    if (errorCount > 0) {
      setShowInvalid(true);
      return;
    }
    isRunning.current = true;
    setFeedback(null);
    try {
      await save.mutateAsync({ group, values: draft.toValues() });
      draft.reset();
      setShowInvalid(false);
      setIsEditing(false);
      setFeedback({ tone: "success", message: t(`groups.${group}.saved`), at: Date.now() });
    } catch (error) {
      if (error instanceof SystemParameterValidationError) {
        draft.setServerErrors(error.errors);
        setShowInvalid(true);
      } else {
        setFeedback({ tone: "danger", message: t("save.failed"), at: Date.now() });
      }
    } finally {
      isRunning.current = false;
    }
  };

  const plainFields = draft.fields.filter((field) => !extraKeys.includes(field.key));

  const cancelEditing = () => {
    draft.reset();
    setShowInvalid(false);
    setIsEditing(false);
  };

  const renderValue = (field: SystemParameterField) => {
    const value = draft.valueOf(field.key);
    return (
      <div key={field.key} className="flex min-w-0 flex-col gap-admin-xs">
        <span className="text-admin-label-md text-admin-ink-muted">{t(`fields.${field.key}.label`)}</span>
        <span className="text-admin-title-sm text-admin-ink">{value === null ? "-" : formatValue(field, value)}</span>
        <span className="text-admin-body-sm text-admin-ink-muted">{helpOf(field)}</span>
      </div>
    );
  };

  const renderField = (field: SystemParameterField) =>
    !isEditing ? (
      renderValue(field)
    ) : (
    <ParameterInput
      key={field.key}
      field={field}
      label={t(`fields.${field.key}.label`)}
      help={helpOf(field)}
      value={draft.textOf(field.key)}
      error={draft.errors[field.key]}
      crossErrorMessage={crossErrorOf?.(field.key)}
      changed={draft.changedKeys.includes(field.key)}
      disabled={save.isPending}
      onChange={(value) => draft.setText(field.key, value)}
      onBlur={() => draft.blur(field.key)}
    />
  );

  const dismissButton = (
    <button type="button" onClick={() => setFeedback(null)} className={adminButtonVariants({ variant: "ghost" })}>
      {t("save.dismiss")}
    </button>
  );

  return (
    <section aria-labelledby={headingId} className="@container flex flex-col overflow-hidden rounded-admin-md border border-admin-border bg-admin-surface">
      <div className="flex flex-col gap-admin-xs border-b border-admin-border px-admin-lg py-admin-md">
        <h2 id={headingId} className="text-admin-title-sm text-admin-ink">
          {t(`groups.${group}.title`)}
        </h2>
        <p className="text-admin-body-md text-admin-ink-muted">{t(`groups.${group}.consequence`)}</p>
      </div>

      {/* Fields pair up once the card is wide enough (container query), whatever the page layout. */}
      <div className="grid flex-1 content-start gap-admin-xl px-admin-lg py-admin-lg @xl:grid-cols-2">
        {plainFields.map((field, index) => (
          // With an odd count the first field takes a full row, so the rest pair up.
          <div key={field.key} className={cn("min-w-0", index === 0 && plainFields.length % 2 === 1 && "@xl:col-span-2")}>
            {renderField(field)}
          </div>
        ))}
        {renderExtra?.(renderField)}
      </div>

      <div className="flex flex-col gap-admin-sm border-t border-admin-border bg-admin-table-header px-admin-lg py-admin-md">
        {feedback &&
          (feedback.tone === "success" ? (
            <AdminTimedNotice key={feedback.at} tone="success" message={feedback.message} action={dismissButton} onDismiss={() => setFeedback(null)} />
          ) : (
            <AdminNotice tone="danger" message={feedback.message} action={dismissButton} />
          ))}
        <p className="text-admin-body-md text-admin-ink">{t(`groups.${group}.applies`)}</p>
        <p className="text-admin-body-sm text-admin-ink-muted">
          {t("save.lastUpdated", { date: formatDateTime(meta.updated_at), name: meta.updated_by.name })}
        </p>
        {isEditing ? (
          <>
            {showInvalid && errorCount > 0 && (
              <p role="alert" className="text-admin-body-sm text-admin-danger">
                {t("save.invalid", { count: errorCount })}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-admin-sm">
              <p role="status" className={draft.isDirty ? "text-admin-body-md font-semibold text-admin-warning" : "text-admin-body-md text-admin-ink-muted"}>
                {draft.isDirty ? t("save.dirty") : t("save.clean")}
              </p>
              <div className="flex flex-wrap gap-admin-sm">
                <button type="button" onClick={cancelEditing} disabled={save.isPending} className={adminButtonVariants({ variant: "secondary" })}>
                  {t("save.discard")}
                </button>
                <button
                  type="button"
                  onClick={() => void handleSave()}
                  disabled={!draft.isDirty || save.isPending}
                  className={adminButtonVariants({ variant: "primary" })}
                >
                  {save.isPending ? t("save.saving") : t("save.save")}
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setFeedback(null);
                setIsEditing(true);
              }}
              aria-label={t("edit.label", { group: t(`groups.${group}.title`) })}
              className={adminButtonVariants({ variant: "secondary" })}
            >
              {t("edit.button")}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
