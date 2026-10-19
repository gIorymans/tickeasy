import type { ReactNode } from "react";
import { Container } from "@/components/layout/container";

interface StatusMessageProps {
  title: string;
  description: string;
  /** Follow-up action(s): one sentence, one next step (DESIGN.md empty and error states). */
  actions?: ReactNode;
  /** Extra content above the title, e.g. a session notice. */
  notice?: ReactNode;
  children?: ReactNode;
}

/** Full-page message for 404, system errors and screens that are not built yet. */
export function StatusMessage({ title, description, actions, notice, children }: StatusMessageProps) {
  return (
    <Container className="py-3xl">
      <div className="flex max-w-reading-max flex-col gap-lg">
        {notice}
        <h1 className="text-headline-lg text-ink">{title}</h1>
        <p className="text-body-md text-ink-muted">{description}</p>
        {children}
        {actions && <div className="flex flex-wrap gap-md">{actions}</div>}
      </div>
    </Container>
  );
}
