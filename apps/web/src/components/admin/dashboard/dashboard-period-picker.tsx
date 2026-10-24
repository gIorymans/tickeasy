"use client";

import { useTranslations } from "next-intl";
import { adminButtonVariants, ADMIN_CONTROL_HEIGHT_CLASS } from "@/components/admin/ui/admin-button-variants";
import { DASHBOARD_MAX_DAYS, DASHBOARD_PERIODS } from "@/lib/admin/dashboard-period";
import { cn } from "@/lib/cn";
import type { DashboardPeriodState } from "./use-dashboard-period";
import { useDayFormat } from "./use-day-format";

/**
 * Period picker: four options in one segmented control, two dates and "Áp dụng" for a custom
 * period, then the days shown and the days compared against, in words.
 */
export function DashboardPeriodPicker({ state }: { state: DashboardPeriodState }) {
  const t = useTranslations("AdminDashboard.period");
  const day = useDayFormat();
  const dateClass = cn(
    "rounded-admin-sm border bg-admin-surface px-admin-sm text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info max-md:text-[16px]",
    ADMIN_CONTROL_HEIGHT_CLASS,
    state.draftError ? "border-admin-danger" : "border-admin-border-strong",
  );

  return (
    <div className="flex flex-col gap-admin-sm">
      <div className="flex flex-wrap items-end gap-admin-md">
        <div role="group" aria-label={t("label")} className="inline-flex rounded-admin-sm border border-admin-border-strong bg-admin-surface p-0.5">
          {DASHBOARD_PERIODS.map((option) => {
            const isActive = option === state.period;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={isActive}
                onClick={() => state.choose(option)}
                className={cn(
                  "h-8 rounded-[3px] px-admin-md text-admin-label-md whitespace-nowrap transition-colors duration-100 max-md:h-10 max-md:px-admin-sm",
                  isActive ? "bg-admin-ink text-admin-surface" : "text-admin-ink-muted hover:bg-admin-row-hover hover:text-admin-ink",
                )}
              >
                {t(`options.${option}`)}
              </button>
            );
          })}
        </div>

        {state.period === "custom" && (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              state.applyCustom();
            }}
            className="flex flex-wrap items-end gap-admin-sm"
          >
            <label className="flex flex-col gap-admin-xs text-admin-label-md text-admin-ink-muted">
              {t("from")}
              <input
                type="date"
                value={state.draft.from}
                max={state.today}
                aria-invalid={state.draftError ? true : undefined}
                aria-describedby={state.draftError ? "dashboard-range-error" : undefined}
                onChange={(event) => state.setDraft({ from: event.target.value })}
                className={dateClass}
              />
            </label>
            <label className="flex flex-col gap-admin-xs text-admin-label-md text-admin-ink-muted">
              {t("to")}
              <input
                type="date"
                value={state.draft.to}
                max={state.today}
                aria-invalid={state.draftError ? true : undefined}
                aria-describedby={state.draftError ? "dashboard-range-error" : undefined}
                onChange={(event) => state.setDraft({ to: event.target.value })}
                className={dateClass}
              />
            </label>
            <button type="submit" className={adminButtonVariants({ variant: "secondary" })}>
              {t("apply")}
            </button>
          </form>
        )}
      </div>

      {state.draftError && (
        <p id="dashboard-range-error" role="alert" className="text-admin-body-sm text-admin-danger">
          {t(`errors.${state.draftError}`, { max: DASHBOARD_MAX_DAYS })}
        </p>
      )}

      {state.range && state.previous && (
        <p className="text-admin-body-sm text-admin-ink-muted">
          <span className="text-admin-ink">{t("range", { from: day.full(state.range.from), to: day.full(state.range.to) })}</span>
          {" · "}
          {t("compare", { from: day.full(state.previous.from), to: day.full(state.previous.to) })}
        </p>
      )}
    </div>
  );
}
