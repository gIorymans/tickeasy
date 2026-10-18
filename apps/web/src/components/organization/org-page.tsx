"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Container } from "@/components/layout/container";
import type { OrgCapability } from "@/lib/organization/permissions";
import { AccessDenied } from "./access-denied";
import { useOrgWorkspace } from "./org-workspace-context";

/**
 * Hides a whole page from roles that never have the capability, so opening its URL directly
 * shows "Không có quyền truy cập" (ORGANIZATION_DESIGN.md Overview, permissions).
 */
export function OrgCapabilityGate({
  capability,
  children,
}: {
  capability: OrgCapability;
  children: ReactNode;
}) {
  const { can } = useOrgWorkspace();
  if (!can(capability)) {
    return (
      <OrgPageContainer>
        <AccessDenied />
      </OrgPageContainer>
    );
  }
  return children;
}

/** Page gutter and vertical rhythm of workspace pages (32px between areas). */
export function OrgPageContainer({ children }: { children: ReactNode }) {
  return <Container width="workspace" className="flex flex-col gap-2xl py-2xl">{children}</Container>;
}

interface OrgPendingPanelProps {
  title: string;
  /** `h2` inside an event profile, where the event name is the page heading. */
  headingLevel?: "h1" | "h2";
}

/**
 * Honest placeholder for a workspace screen owned by a later task, so navigation never leads to
 * a dead end or a fake screen.
 */
export function OrgPendingPanel({ title, headingLevel = "h1" }: OrgPendingPanelProps) {
  const t = useTranslations("OrgPending");
  const Heading = headingLevel;
  return (
    <section className="flex flex-col gap-md">
      <Heading className={headingLevel === "h1" ? "text-headline-lg text-ink" : "text-headline-md text-ink"}>
        {title}
      </Heading>
      <p className="bg-surface p-xl text-body-md text-ink-muted">{t("body")}</p>
    </section>
  );
}
