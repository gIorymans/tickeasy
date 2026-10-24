"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { adminButtonVariants } from "./admin-button-variants";

interface AdminMoveButtonsProps {
  /** Name of the row, read by assistive tech: "Chuyển Âm nhạc lên". */
  name: string;
  index: number;
  count: number;
  onMove: (toIndex: number) => void;
  disabled?: boolean;
}

/**
 * Up / Down buttons of an ordered admin list (ADMIN_DESIGN.md: the main way to reorder, drag and
 * drop is only an extra). The first row cannot go up and the last cannot go down.
 */
export function AdminMoveButtons({ name, index, count, onMove, disabled = false }: AdminMoveButtonsProps) {
  const t = useTranslations("AdminUi.move");
  const buttonClass = cn(adminButtonVariants({ variant: "secondary" }), "h-8 px-admin-sm");
  return (
    <>
      <button
        type="button"
        onClick={() => onMove(index - 1)}
        disabled={disabled || index === 0}
        aria-label={t("upLabel", { name })}
        className={buttonClass}
      >
        <ArrowUp aria-hidden size={16} strokeWidth={1.75} />
        {t("up")}
      </button>
      <button
        type="button"
        onClick={() => onMove(index + 1)}
        disabled={disabled || index === count - 1}
        aria-label={t("downLabel", { name })}
        className={buttonClass}
      >
        <ArrowDown aria-hidden size={16} strokeWidth={1.75} />
        {t("down")}
      </button>
    </>
  );
}
