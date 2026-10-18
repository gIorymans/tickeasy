import type { ReactNode } from "react";

/**
 * Group of fields with a `headline-sm` title, plus one sentence when the group has business
 * consequences (ORGANIZATION_DESIGN.md Components, forms).
 */
export function StepSection({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-lg bg-surface p-lg md:p-xl">
      <div className="flex flex-col gap-xs">
        <h2 className="text-headline-sm text-ink">{title}</h2>
        {description && <p className="text-body-sm text-ink-muted">{description}</p>}
      </div>
      {children}
    </section>
  );
}
