"use client";

import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import { Container } from "@/components/layout/container";
import type { OrgMembership } from "@/types/organization";

/**
 * Band under the header while the organization is suspended (business rule 3.6), with the
 * reason the platform admin recorded.
 */
export function SuspensionBanner({ membership }: { membership: OrgMembership }) {
  const t = useTranslations("OrgAccess");
  const { suspensionReason } = membership.organization;

  return (
    <div className="bg-danger-surface">
      <Container width="workspace" className="flex flex-col gap-xs py-md text-ink">
        <p className="text-label-lg">{t("suspendedTitle")}</p>
        {suspensionReason && (
          <p className="text-body-sm">{t("suspendedReason", { reason: suspensionReason })}</p>
        )}
        <p className="text-body-sm">{t("suspendedBody")}</p>
      </Container>
    </div>
  );
}

/** Tells the member their role changed mid-session and the navigation was reloaded (rule 5.3). */
export function RoleChangedNotice({ onDismiss }: { onDismiss: () => void }) {
  const t = useTranslations("OrgAccess");

  return (
    <div role="alert" className="bg-warning-surface">
      <Container width="workspace" className="flex items-start justify-between gap-md py-sm">
        <p className="py-sm text-body-sm text-ink">{t("roleChanged")}</p>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={t("dismiss")}
          className="inline-flex size-tap-min shrink-0 items-center justify-center rounded-sm text-ink"
        >
          <X aria-hidden size={20} strokeWidth={1.75} />
        </button>
      </Container>
    </div>
  );
}
