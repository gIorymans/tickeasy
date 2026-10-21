import { CheckCircle2, CircleAlert, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

const TONE_CLASS = {
  info: "bg-admin-info-surface",
  warning: "bg-admin-warning-surface",
  danger: "bg-admin-danger-surface",
  success: "bg-admin-success-surface",
} as const;

const TONE_ICON = {
  info: { Icon: Info, className: "text-admin-info" },
  warning: { Icon: TriangleAlert, className: "text-admin-warning" },
  danger: { Icon: CircleAlert, className: "text-admin-danger" },
  success: { Icon: CheckCircle2, className: "text-admin-success" },
} as const;

interface AdminNoticeProps {
  tone: keyof typeof TONE_CLASS;
  /** One sentence saying what happened. */
  message: string;
  /** One recovery or follow-up action, e.g. "Thử lại". */
  action?: ReactNode;
  className?: string;
}

/**
 * `notice-info`, `notice-warning`, `notice-danger`, `notice-success`: tinted block, semantic icon on the left,
 * one sentence and one action. A danger notice replaces only the region that failed.
 */
export function AdminNotice({ tone, message, action, className }: AdminNoticeProps) {
  const { Icon, className: iconClass } = TONE_ICON[tone];
  return (
    <div
      role={tone === "danger" ? "alert" : "status"}
      className={cn(
        "flex flex-wrap items-center gap-x-admin-md gap-y-admin-sm rounded-admin-sm p-admin-md text-admin-body-md text-admin-ink",
        TONE_CLASS[tone],
        className,
      )}
    >
      <div className="flex min-w-0 flex-1 items-center gap-admin-sm">
        <Icon aria-hidden size={16} strokeWidth={1.75} className={cn("shrink-0", iconClass)} />
        <p className="min-w-0">{message}</p>
      </div>
      {action}
    </div>
  );
}