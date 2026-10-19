"use client";

import { Check, Copy, TriangleAlert } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { cn } from "@/lib/cn";
import { getSlaState } from "@/lib/admin/sla";

/** Dash for an empty cell, in `ink-subtle`, so no cell is left blank. */
export function AdminEmptyValue() {
  const t = useTranslations("AdminUi");
  return (
    <span className="text-admin-ink-subtle">
      <span aria-hidden>-</span>
      <span className="sr-only">{t("empty")}</span>
    </span>
  );
}

/**
 * `cell-number` / `cell-number-negative`: full VND with tabular figures; a negative amount keeps
 * its minus sign (the information) and turns `danger` (the support).
 * @param emphasis `number-total` weight for totals and figures to stress
 */
export function AdminMoney({ amount, emphasis = false }: { amount: number; emphasis?: boolean }) {
  const { formatMoney } = useAdminFormatters();
  return (
    <span
      className={cn(
        "whitespace-nowrap",
        emphasis ? "text-admin-number-total" : "text-admin-number-md",
        amount < 0 ? "text-admin-danger" : "text-admin-ink",
      )}
    >
      {formatMoney(amount)}
    </span>
  );
}

/** Table date and time with the year ("17/10/2026 14:05"), tabular figures. */
export function AdminDateTime({ value }: { value: string | null }) {
  const { formatDateTime } = useAdminFormatters();
  if (!value) return <AdminEmptyValue />;
  return (
    <time dateTime={value} className="text-admin-number-md whitespace-nowrap">
      {formatDateTime(value)}
    </time>
  );
}

const COPIED_RESET_MS = 2_000;

/**
 * `cell-code`: a machine string in `code-md` with a copy button that shows while the row is
 * hovered or focused (the row carries the `group/row` class).
 */
export function AdminCode({ value }: { value: string | null }) {
  const t = useTranslations("AdminUi");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (copyState === "idle") return;
    const timer = setTimeout(() => setCopyState("idle"), COPIED_RESET_MS);
    return () => clearTimeout(timer);
  }, [copyState]);

  if (!value) return <AdminEmptyValue />;

  const copy = () => {
    navigator.clipboard.writeText(value).then(
      () => setCopyState("copied"),
      () => setCopyState("failed"),
    );
  };

  return (
    <span className="inline-flex items-center gap-admin-xs">
      <span className="font-admin-mono text-admin-code-md whitespace-nowrap text-admin-ink">{value}</span>
      <button
        type="button"
        onClick={copy}
        aria-label={t("copyValue", { value })}
        className={cn(
          "inline-flex size-admin-xl shrink-0 items-center justify-center rounded-admin-sm text-admin-ink-muted hover:bg-admin-row-hover hover:text-admin-ink",
          "focus-visible:opacity-100 group-focus-within/row:opacity-100 group-hover/row:opacity-100 max-md:opacity-100 pointer-coarse:opacity-100",
          copyState === "idle" && "opacity-0",
        )}
      >
        {copyState === "copied" ? (
          <Check aria-hidden size={16} strokeWidth={1.75} />
        ) : (
          <Copy aria-hidden size={16} strokeWidth={1.75} />
        )}
      </button>
      <span role="status" className="sr-only">
        {copyState === "copied" ? t("copied") : copyState === "failed" ? t("copyFailed") : ""}
      </span>
    </span>
  );
}

/**
 * SLA countdown in working days: `sla-due` ("Còn 2 ngày"), `sla-due-soon` ("Còn 5 giờ", warning,
 * bold) and `sla-overdue` ("Quá hạn 1 ngày", danger, bold, warning icon). Computed once from the
 * time the page was loaded; no live ticking.
 * @param dueSoonHours system parameter `sla_due_soon_hours`
 * @param nowMs time the list was loaded
 */
export function AdminSlaDue({
  dueAt,
  dueSoonHours,
  nowMs,
}: {
  dueAt: string | null;
  dueSoonHours: number;
  nowMs: number;
}) {
  const t = useTranslations("AdminUi.sla");
  if (!dueAt) return <AdminEmptyValue />;
  const state = getSlaState(dueAt, nowMs, dueSoonHours);

  if (state.tone === "due") {
    return <span className="text-admin-number-md whitespace-nowrap text-admin-ink-muted">{t("due", { days: state.days })}</span>;
  }
  if (state.tone === "dueSoon") {
    return <span className="text-admin-number-total whitespace-nowrap text-admin-warning">{t("dueSoon", { hours: state.hours })}</span>;
  }
  return (
    <span className="inline-flex items-center gap-admin-xs text-admin-number-total whitespace-nowrap text-admin-danger">
      <TriangleAlert aria-hidden size={16} strokeWidth={1.75} />
      {state.unit === "days" ? t("overdueDays", { days: state.value }) : t("overdueHours", { hours: state.value })}
    </span>
  );
}
