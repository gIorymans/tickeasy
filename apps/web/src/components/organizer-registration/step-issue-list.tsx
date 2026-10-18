"use client";

import { useTranslations } from "next-intl";
import { getFieldStep, type StepFieldKey, type StepIssue } from "@/lib/organizer/application-form";
import type { OrganizerType } from "@/types/organizer-application";

interface StepIssueListProps {
  id: string;
  issues: readonly StepIssue[];
  /** On the last step the list spans every step, so each item names its step. */
  showStep: boolean;
  orgType: OrganizerType;
  onSelect: (field: StepFieldKey) => void;
}

/**
 * Why "Tiếp tục" or "Nộp hồ sơ" is disabled: each missing or invalid field, linked to the field
 * (ORGANIZATION_DESIGN.md, multi-step forms).
 */
export function StepIssueList({ id, issues, showStep, orgType, onSelect }: StepIssueListProps) {
  const t = useTranslations("OrganizerRegistration");

  return (
    <div id={id} className="flex flex-col gap-xs">
      <p className="text-label-md text-danger">{t("issues.title", { count: issues.length })}</p>
      <ul className="flex flex-col">
        {issues.map((issue) => (
          <li key={issue.field}>
            <button
              type="button"
              onClick={() => onSelect(issue.field)}
              className="inline-flex min-h-tap-min items-center text-left text-body-sm text-danger underline underline-offset-4"
            >
              {showStep && `${t(`steps.${getFieldStep(issue.field, orgType)}`)} · `}
              {t(`fields.${issue.field}`)}: {t(`errors.${issue.key}`)}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
