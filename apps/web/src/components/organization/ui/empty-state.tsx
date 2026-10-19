import type { ReactNode } from "react";

interface EmptyStateProps {
  /** One sentence saying what is missing, e.g. "Chưa có sự kiện nào". */
  message: string;
  /** The one next step, e.g. the yellow "Tạo sự kiện" button. */
  action?: ReactNode;
}

/** Empty area: one sentence and one action, no illustration or sample data. */
export function EmptyState({ message, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-start gap-lg bg-surface p-xl">
      <p className="text-body-md text-ink">{message}</p>
      {action}
    </div>
  );
}
