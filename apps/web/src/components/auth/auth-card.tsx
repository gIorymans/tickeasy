"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { Container } from "@/components/layout/container";

interface AuthCardProps {
  title: string;
  /** One sentence under the title: what this step needs. */
  description?: ReactNode;
  /**
   * Moves focus to the title when the card appears, for steps that replace the previous one on
   * the same page (verification code, new password), so screen readers announce the new step.
   */
  focusTitle?: boolean;
  children: ReactNode;
}

/** White panel of the sign-in, sign-up and password reset screens, on the page background. */
export function AuthCard({ title, description, focusTitle = false, children }: AuthCardProps) {
  const titleRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (focusTitle) titleRef.current?.focus();
  }, [focusTitle]);

  return (
    <Container className="py-2xl md:py-3xl">
      <div className="grid grid-cols-1 md:grid-cols-12 md:gap-x-gutter-desktop">
        <section className="flex flex-col gap-xl bg-surface p-lg md:col-span-8 md:p-2xl lg:col-span-5">
          <header className="flex flex-col gap-sm">
            <h1 ref={titleRef} tabIndex={-1} className="text-headline-lg text-ink outline-none">
              {title}
            </h1>
            {description && <p className="text-body-md text-ink-muted">{description}</p>}
          </header>
          {children}
        </section>
      </div>
    </Container>
  );
}

/** Placeholder of an account screen while its query string is read on the client. */
export function AuthCardLoading({ title, label }: { title: string; label: string }) {
  return (
    <AuthCard title={title}>
      <p role="status" className="text-body-md text-ink-muted">
        {label}
      </p>
    </AuthCard>
  );
}
