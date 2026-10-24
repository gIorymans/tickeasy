"use client";

import { useTranslations } from "next-intl";
import { useRef, type KeyboardEvent } from "react";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { cn } from "@/lib/cn";
import type { FeeRateScope } from "@/types/admin";
import type { FeeRateDraft } from "./use-fee-rate-draft";

/** The three levels in the order the system tries them at approval. */
export const FEE_RATE_LEVELS: readonly FeeRateScope[] = ["EVENT", "ORGANIZATION", "PLATFORM"];

export const feeRateTabId = (level: FeeRateScope) => `fee-rate-tab-${level}`;
export const feeRatePanelId = (level: FeeRateScope) => `fee-rate-panel-${level}`;

/**
 * One tab per priority level ("1 · Theo sự kiện  1 sự kiện"), with a badge when it holds unsaved
 * changes or a field to fix, so edits in a hidden tab are not forgotten. Arrow keys move between
 * tabs (WAI-ARIA tabs pattern, automatic activation).
 */
export function FeeRateTabs({ draft, active, onChange }: { draft: FeeRateDraft; active: FeeRateScope; onChange: (level: FeeRateScope) => void }) {
  const t = useTranslations("AdminFeeRates.tabs");
  const { formatFeeRate } = useAdminFormatters();
  const refs = useRef<Partial<Record<FeeRateScope, HTMLButtonElement | null>>>({});
  const countOf = (rows: { edit: unknown }[]) => rows.filter((row) => row.edit !== "remove").length;
  const summary: Record<FeeRateScope, string> = {
    EVENT: t("eventCount", { count: countOf(draft.eventRows) }),
    ORGANIZATION: t("organizationCount", { count: countOf(draft.organizationRows) }),
    PLATFORM: formatFeeRate(draft.platformBp),
  };
  const errorLevel = draft.firstErrorLevel;

  const handleKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = FEE_RATE_LEVELS.length - 1;
    const next = { ArrowRight: index === last ? 0 : index + 1, ArrowLeft: index === 0 ? last : index - 1, Home: 0, End: last }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const level = FEE_RATE_LEVELS[next];
    if (!level) return;
    onChange(level);
    refs.current[level]?.focus();
  };

  return (
    <div className="border-b border-admin-border px-admin-sm pt-admin-xs md:px-admin-xs">
      <div role="tablist" aria-label={t("label")} className="grid grid-cols-3 md:flex">
        {FEE_RATE_LEVELS.map((level, index) => {
          const isActive = level === active;
          const changes = draft.changeCounts[level];
          return (
            <button
              key={level}
              ref={(element) => {
                refs.current[level] = element;
              }}
              type="button"
              role="tab"
              id={feeRateTabId(level)}
              aria-selected={isActive}
              aria-controls={feeRatePanelId(level)}
              tabIndex={isActive ? 0 : -1}
              onClick={() => onChange(level)}
              onKeyDown={(event) => handleKeyDown(event, index)}
              className={cn(
                "flex min-w-0 flex-col items-start gap-0.5 border-b-2 px-admin-sm py-admin-md md:shrink-0 md:px-admin-md text-left transition-colors duration-100 ease-out focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-admin-info",
                isActive ? "border-admin-ink text-admin-ink" : "border-transparent text-admin-ink-muted hover:text-admin-ink",
              )}
            >
              <span className="flex items-start gap-admin-sm text-admin-label-md md:items-center md:whitespace-nowrap">
                <span
                  aria-hidden
                  className={cn(
                    "inline-flex size-5 shrink-0 items-center justify-center rounded-full text-admin-label-sm",
                    isActive ? "bg-admin-ink text-admin-surface" : "bg-admin-surface-sunken text-admin-ink-muted",
                  )}
                >
                  {index + 1}
                </span>
                <span className="sr-only">{t("priority", { order: index + 1 })}: </span>
                {t(`levels.${level}`)}
              </span>
              <span className="flex flex-wrap items-center gap-admin-xs text-admin-body-sm md:flex-nowrap md:whitespace-nowrap md:pl-7">
                <span className="text-admin-number-md">{summary[level]}</span>
                {errorLevel === level ? (
                  <AdminStatusTag tone="danger" label={t("error")} />
                ) : (
                  changes > 0 && <AdminStatusTag tone="warning" label={t("changed", { count: changes })} />
                )}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
