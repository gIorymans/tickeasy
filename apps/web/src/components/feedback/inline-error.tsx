import type { ReactNode } from "react";

interface InlineErrorProps {
  message: string;
  /** Recovery action, e.g. a retry button. */
  action?: ReactNode;
}

/** Error for one section of a page: what happened and how to recover, without blocking the rest. */
export function InlineError({ message, action }: InlineErrorProps) {
  return (
    <div role="alert" className="flex flex-col items-start gap-md bg-danger-surface p-lg">
      <p className="text-body-sm text-ink">{message}</p>
      {action}
    </div>
  );
}
