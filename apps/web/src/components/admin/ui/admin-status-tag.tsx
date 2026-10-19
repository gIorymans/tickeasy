import { cn } from "@/lib/cn";
import type { AdminStatusTone } from "@/lib/admin/status";

const TONE_CLASS: Record<AdminStatusTone, string> = {
  info: "bg-admin-info-surface text-admin-info",
  warning: "bg-admin-warning-surface text-admin-warning",
  success: "bg-admin-success-surface text-admin-success",
  danger: "bg-admin-danger-surface text-admin-danger",
  neutral: "bg-admin-neutral-tag-surface text-admin-neutral-tag",
};

/** `status-tag-*`: always a word, never a lone colour dot (ADMIN_DESIGN.md Components). */
export function AdminStatusTag({ tone, label }: { tone: AdminStatusTone; label: string }) {
  return (
    <span
      className={cn(
        "inline-flex max-w-full items-center rounded-admin-sm px-[6px] py-admin-xs text-admin-label-sm whitespace-nowrap",
        TONE_CLASS[tone],
      )}
    >
      {label}
    </span>
  );
}
