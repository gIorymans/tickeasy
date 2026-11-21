"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Switch } from "react-aria-components";
import { DIFF_CHANGED_ONLY_THRESHOLD } from "@/config/admin-ui";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { cn } from "@/lib/cn";
import { AdminEmptyValue } from "./admin-cells";

export type DiffValue =
  | { kind: "text"; value: string | null }
  | { kind: "money"; value: number | null }
  | { kind: "quantity"; value: number | null };

export interface DiffField {
  id: string;
  label: string;
  current: DiffValue;
  proposed: DiffValue;
  /**
   * Whether the field changed, when the server knows better than the shown values: masked numbers
   * that differ only in hidden digits look the same. Defaults to comparing the values.
   */
  changed?: boolean;
}

function isChanged(field: DiffField): boolean {
  return field.changed ?? field.current.value !== field.proposed.value;
}

/**
 * Change comparison (ADMIN_DESIGN.md Components, "So sánh thay đổi"): "Đang hiển thị" and
 * "Đề xuất" side by side; a changed field is highlighted only in the proposal and labelled
 * "Đã đổi"; the old value stays readable (no strike-through). Money and quantities also show the
 * difference ("500.000 ₫ → 650.000 ₫, +30%"). "Chỉ hiện trường đã đổi" starts on above 10 fields.
 */
export function AdminChangeDiff({ fields, caption }: { fields: DiffField[]; caption: string }) {
  const t = useTranslations("AdminUi.diff");
  const { formatMoney, formatCount, formatPercentChange } = useAdminFormatters();
  const [changedOnly, setChangedOnly] = useState(fields.length > DIFF_CHANGED_ONLY_THRESHOLD);
  const changedCount = fields.filter(isChanged).length;
  const shown = changedOnly ? fields.filter(isChanged) : fields;

  const formatValue = (value: DiffValue) => {
    if (value.value === null) return null;
    if (value.kind === "money") return formatMoney(value.value);
    if (value.kind === "quantity") return formatCount(value.value);
    return value.value;
  };

  const describeChange = (field: DiffField): string | null => {
    const { current, proposed } = field;
    if (current.kind === "text" || proposed.kind === "text") return null;
    if (current.value === null || proposed.value === null) return null;
    const from = formatValue(current) ?? "";
    const to = formatValue(proposed) ?? "";
    if (current.value === 0) return t("delta", { from, to });
    return t("deltaWithRate", {
      from,
      to,
      rate: formatPercentChange((proposed.value - current.value) / current.value),
    });
  };

  return (
    <section className="flex flex-col gap-admin-md">
      <div className="flex flex-wrap items-center justify-between gap-admin-md">
        <p className="text-admin-body-md text-admin-ink-muted">
          {t("summary", { changed: changedCount, total: fields.length })}
        </p>
        <Switch
          isSelected={changedOnly}
          onChange={setChangedOnly}
          className="group inline-flex min-h-admin-control cursor-pointer items-center gap-admin-sm text-admin-label-md text-admin-ink max-md:min-h-admin-tap-min"
        >
          <span
            aria-hidden
            className="flex h-admin-xl w-admin-3xl items-center rounded-admin-full border border-admin-border-strong bg-admin-surface-sunken p-[2px] transition-colors duration-100 ease-out group-data-[selected]:border-admin-ink group-data-[selected]:bg-admin-ink group-data-[focus-visible]:outline-2 group-data-[focus-visible]:outline-offset-2 group-data-[focus-visible]:outline-admin-info"
          >
            <span className="size-admin-lg rounded-admin-full border border-admin-border-strong bg-admin-surface transition-transform duration-100 ease-out group-data-[selected]:translate-x-admin-xl" />
          </span>
          {t("changedOnly")}
        </Switch>
      </div>
      <div className="overflow-clip rounded-admin-md border border-admin-border bg-admin-surface">
        <table className="w-full border-separate border-spacing-0 text-admin-body-md">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <th scope="col" className="h-admin-row-head w-1/4 border-b border-admin-border-strong bg-admin-table-header px-admin-md text-left text-admin-table-head text-admin-ink-muted">
                {t("field")}
              </th>
              <th scope="col" className="h-admin-row-head border-b border-admin-border-strong bg-admin-table-header px-admin-md text-left text-admin-table-head text-admin-ink-muted">
                {t("current")}
              </th>
              <th scope="col" className="h-admin-row-head border-b border-admin-border-strong bg-admin-table-header px-admin-md text-left text-admin-table-head text-admin-ink-muted">
                {t("proposed")}
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((field) => {
              const changed = isChanged(field);
              const change = changed ? describeChange(field) : null;
              const isNumber = field.current.kind !== "text";
              const current = formatValue(field.current);
              const proposed = formatValue(field.proposed);
              return (
                <tr key={field.id}>
                  <th scope="row" className="border-b border-admin-border p-admin-md text-left align-top font-normal text-admin-ink-muted">
                    {field.label}
                  </th>
                  <td className={cn("border-b border-admin-border p-admin-md align-top break-words text-admin-ink", isNumber && "text-admin-number-md")}>
                    {current ?? <AdminEmptyValue />}
                  </td>
                  <td
                    className={cn(
                      "border-b border-admin-border p-admin-md align-top break-words",
                      changed ? "bg-admin-marker text-admin-on-marker" : "text-admin-ink",
                      isNumber && "text-admin-number-md",
                    )}
                  >
                    <div className="flex flex-col gap-admin-xs">
                      {changed && (
                        <span className="text-admin-label-sm">{t("changed")}</span>
                      )}
                      <span>{proposed ?? <AdminEmptyValue />}</span>
                      {change && <span className="text-admin-body-sm">{`${field.label}: ${change}`}</span>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
