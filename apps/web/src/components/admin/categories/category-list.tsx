"use client";

import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, type DragEvent } from "react";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminCode } from "@/components/admin/ui/admin-cells";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { cn } from "@/lib/cn";
import type { AdminCategoryDto } from "@/types/admin";

interface CategoryListProps {
  categories: readonly AdminCategoryDto[];
  /** Ids of categories whose on/off change is being saved. */
  pendingToggleIds: ReadonlySet<string>;
  onMove: (id: string, toIndex: number) => void;
  onToggle: (category: AdminCategoryDto) => void;
  onEdit: (category: AdminCategoryDto) => void;
}

const HEAD = "h-admin-row-head border-b border-admin-border-strong bg-admin-table-header px-admin-md text-left text-admin-table-head whitespace-nowrap text-admin-ink-muted";
const CELL = "h-admin-row border-b border-admin-border px-admin-md align-middle";
const SMALL_BUTTON = "h-8 px-admin-sm";

/**
 * Ordered category list (TASK 15.1): Up / Down buttons move a row one place; on desktop a row can
 * also be dragged by its handle. Below 768px rows become stacked cards with the same controls.
 */
export function CategoryList({ categories, pendingToggleIds, onMove, onToggle, onEdit }: CategoryListProps) {
  const t = useTranslations("AdminCategories");
  const { formatCount } = useAdminFormatters();
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dropIndex, setDropIndex] = useState<number | null>(null);
  const last = categories.length - 1;

  const moveButtons = (category: AdminCategoryDto, index: number) => (
    <>
      <button
        type="button"
        onClick={() => onMove(category.id, index - 1)}
        disabled={index === 0}
        aria-label={t("moveUpLabel", { name: category.name.vi })}
        className={cn(adminButtonVariants({ variant: "secondary" }), SMALL_BUTTON)}
      >
        <ArrowUp aria-hidden size={16} strokeWidth={1.75} />
        {t("moveUp")}
      </button>
      <button
        type="button"
        onClick={() => onMove(category.id, index + 1)}
        disabled={index === last}
        aria-label={t("moveDownLabel", { name: category.name.vi })}
        className={cn(adminButtonVariants({ variant: "secondary" }), SMALL_BUTTON)}
      >
        <ArrowDown aria-hidden size={16} strokeWidth={1.75} />
        {t("moveDown")}
      </button>
    </>
  );

  const editButton = (category: AdminCategoryDto) => (
    <button
      type="button"
      onClick={() => onEdit(category)}
      aria-label={t("editLabel", { name: category.name.vi })}
      className={cn(adminButtonVariants({ variant: "ghost" }), SMALL_BUTTON)}
    >
      {t("edit")}
    </button>
  );

  const toggle = (category: AdminCategoryDto) => (
    <CategorySwitch
      checked={category.is_active}
      disabled={pendingToggleIds.has(category.id)}
      label={t("toggleLabel", { name: category.name.vi })}
      stateLabel={category.is_active ? t("on") : t("off")}
      onChange={() => onToggle(category)}
    />
  );

  const dragProps = (category: AdminCategoryDto, index: number) => ({
    onDragOver: (event: DragEvent) => {
      if (!draggedId) return;
      event.preventDefault();
      const box = event.currentTarget.getBoundingClientRect();
      setDropIndex(event.clientY < box.top + box.height / 2 ? index : index + 1);
    },
    onDrop: (event: DragEvent) => {
      event.preventDefault();
      if (draggedId && dropIndex !== null) {
        const from = categories.findIndex((item) => item.id === draggedId);
        // Dropping below the dragged row shifts the target up by one once the row is taken out.
        const to = dropIndex > from ? dropIndex - 1 : dropIndex;
        if (to !== from) onMove(draggedId, to);
      }
      setDraggedId(null);
      setDropIndex(null);
    },
    className: cn(
      draggedId === category.id && "opacity-50",
      dropIndex === index && "shadow-[inset_0_2px_0_var(--color-admin-info)]",
      dropIndex === index + 1 && index === last && "shadow-[inset_0_-2px_0_var(--color-admin-info)]",
    ),
  });

  return (
    <div className="rounded-admin-md border border-admin-border bg-admin-surface">
      <table className="w-full border-collapse text-admin-body-md max-md:hidden">
        <caption className="sr-only">{t("caption")}</caption>
        <thead>
          <tr>
            <th scope="col" className={HEAD}>
              {t("columns.order")}
            </th>
            <th scope="col" className={HEAD}>
              {t("columns.nameVi")}
            </th>
            <th scope="col" className={HEAD}>
              {t("columns.nameEn")}
            </th>
            <th scope="col" className={HEAD}>
              {t("columns.slug")}
            </th>
            <th scope="col" className={cn(HEAD, "text-right")}>
              {t("columns.eventCount")}
            </th>
            <th scope="col" className={HEAD}>
              {t("columns.active")}
            </th>
            <th scope="col" className={cn(HEAD, "text-right")}>
              {t("columns.actions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {categories.map((category, index) => {
            const drag = dragProps(category, index);
            return (
              <tr key={category.id} onDragOver={drag.onDragOver} onDrop={drag.onDrop} className={cn("group/row", drag.className)}>
                <td className={cn(CELL, "whitespace-nowrap")}>
                  <span className="inline-flex items-center gap-admin-xs">
                    <span
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.effectAllowed = "move";
                        event.dataTransfer.setData("text/plain", category.id);
                        setDraggedId(category.id);
                      }}
                      onDragEnd={() => {
                        setDraggedId(null);
                        setDropIndex(null);
                      }}
                      title={t("dragLabel", { name: category.name.vi })}
                      aria-hidden
                      className="cursor-grab text-admin-ink-subtle hover:text-admin-ink active:cursor-grabbing"
                    >
                      <GripVertical size={16} strokeWidth={1.75} />
                    </span>
                    <span className="text-admin-number-md">{index + 1}</span>
                  </span>
                </td>
                <td className={cn(CELL, "break-words text-admin-ink")}>{category.name.vi}</td>
                <td className={cn(CELL, "break-words text-admin-ink")}>{category.name.en}</td>
                <td className={cn(CELL, "whitespace-nowrap")}>
                  <AdminCode value={category.slug} />
                </td>
                <td className={cn(CELL, "text-right text-admin-number-md")}>{formatCount(category.event_count)}</td>
                <td className={cn(CELL, "whitespace-nowrap")}>{toggle(category)}</td>
                <td className={cn(CELL, "whitespace-nowrap text-right")}>
                  <span className="inline-flex gap-admin-xs">
                    {moveButtons(category, index)}
                    {editButton(category)}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      <ol aria-label={t("caption")} className="divide-y divide-admin-border md:hidden">
        {categories.map((category, index) => (
          <li key={category.id} className="flex flex-col gap-admin-sm p-admin-md">
            <div className="flex items-start justify-between gap-admin-sm">
              <div className="min-w-0">
                <p className="break-words text-admin-body-md text-admin-ink">
                  <span className="mr-admin-sm text-admin-number-md text-admin-ink-muted">{index + 1}.</span>
                  {category.name.vi}
                </p>
                <p className="break-words text-admin-body-sm text-admin-ink-muted">{category.name.en}</p>
              </div>
              {toggle(category)}
            </div>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-admin-md gap-y-admin-xs text-admin-body-sm">
              <dt className="text-admin-ink-muted">{t("columns.slug")}</dt>
              <dd className="min-w-0 text-right font-admin-mono break-all text-admin-ink">{category.slug}</dd>
              <dt className="text-admin-ink-muted">{t("columns.eventCount")}</dt>
              <dd className="text-right text-admin-ink">{formatCount(category.event_count)}</dd>
            </dl>
            <div className="flex flex-wrap gap-admin-xs">
              {moveButtons(category, index)}
              {editButton(category)}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

interface CategorySwitchProps {
  checked: boolean;
  disabled: boolean;
  /** What the switch controls, read by assistive tech. */
  label: string;
  /** Visible "Bật" / "Tắt", so the state is not shown by colour alone. */
  stateLabel: string;
  onChange: () => void;
}

function CategorySwitch({ checked, disabled, label, stateLabel, onChange }: CategorySwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={onChange}
      className="inline-flex min-h-admin-control items-center gap-admin-sm rounded-admin-sm text-admin-body-md text-admin-ink disabled:opacity-60 max-md:min-h-admin-tap-min"
    >
      <span
        aria-hidden
        className={cn(
          "relative inline-block h-5 w-9 shrink-0 rounded-full transition-colors motion-reduce:transition-none",
          checked ? "bg-admin-primary" : "bg-admin-border-strong",
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-4 rounded-full bg-admin-surface transition-transform motion-reduce:transition-none",
            checked && "translate-x-4",
          )}
        />
      </span>
      <span aria-hidden>{stateLabel}</span>
    </button>
  );
}
