"use client";

import { useTranslations } from "next-intl";
import { useId, type ReactNode } from "react";
import { useOrgWorkspace } from "../org-workspace-context";

interface RepresentativeOnlySectionProps {
  title: string;
  /** Content every org manager may read, e.g. the current legal details. */
  children: ReactNode;
  /** Buttons reserved for the legal representative (business rule 6.3). */
  actions: ReactNode;
}

/**
 * Area whose actions belong to the legal representative only. The heading carries the
 * "Chỉ Người đại diện" note; other org managers see the content but not the buttons.
 */
export function RepresentativeOnlySection({ title, children, actions }: RepresentativeOnlySectionProps) {
  const t = useTranslations("OrgAccess");
  const { can } = useOrgWorkspace();
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-lg bg-surface p-xl">
      <div className="flex flex-wrap items-baseline gap-x-md gap-y-xs">
        <h2 id={headingId} className="text-headline-sm text-ink">
          {title}
        </h2>
        <p className="text-label-sm text-ink-subtle">{t("representativeOnly")}</p>
      </div>
      {children}
      {can("representativeActions") && <div className="flex flex-wrap gap-md">{actions}</div>}
    </section>
  );
}
