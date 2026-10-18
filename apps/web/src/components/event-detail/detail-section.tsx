import type { ReactNode } from "react";

interface DetailSectionProps {
  /** Unique within the page; links the heading to the section for assistive tech. */
  id: string;
  title: string;
  children: ReactNode;
}

/** Content block of the event page: `headline-md` heading and its body, no card around it. */
export function DetailSection({ id, title, children }: DetailSectionProps) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-lg">
      <h2 id={id} className="scroll-mt-[calc(var(--spacing-4xl)+var(--spacing-lg))] text-headline-md text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}
