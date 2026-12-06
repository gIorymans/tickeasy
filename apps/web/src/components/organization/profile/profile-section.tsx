"use client";

import { Lock } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";

/** One profile area: heading, optional representative-only mark, actions on the right. */
export function ProfileSection({ title, representativeOnly = false, actions, children }: { title: string; representativeOnly?: boolean; actions?: ReactNode; children: ReactNode }) {
  const t = useTranslations("OrgAccess");
  const headingId = useId();
  return <section aria-labelledby={headingId} className="flex flex-col gap-xl bg-surface p-lg sm:p-xl">
    <header className="flex flex-wrap items-center justify-between gap-md">
      <div className="flex flex-wrap items-center gap-x-md gap-y-xs">
        <h2 id={headingId} className="text-headline-sm text-ink">{title}</h2>
        {representativeOnly && <span className="inline-flex items-center gap-xs text-label-sm text-ink-subtle"><Lock className="size-4" strokeWidth={1.75} aria-hidden="true" />{t("representativeOnly")}</span>}
      </div>
      {actions && <div className="flex flex-wrap gap-sm">{actions}</div>}
    </header>
    {children}
  </section>;
}

/** Short status line with a leading icon; the text carries the meaning, the icon only reinforces it. */
export function ProfileNote({ icon, children, tone = "muted" }: { icon: ReactNode; children: ReactNode; tone?: "muted" | "danger" }) {
  return <p className={`flex items-start gap-sm text-body-sm ${tone === "danger" ? "text-danger" : "text-ink-muted"}`}><span className="mt-[2px] shrink-0 [&>svg]:size-4">{icon}</span><span className="min-w-0">{children}</span></p>;
}
