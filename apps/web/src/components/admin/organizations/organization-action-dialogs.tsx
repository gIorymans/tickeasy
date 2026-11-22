"use client";

import { useTranslations } from "next-intl";
import { AdminConfirmDialog, type ConfirmReasonOption } from "@/components/admin/ui/admin-confirm-dialog";
import {
  useReassignRepresentative,
  useRemoveDisplayContent,
  useSuspendOrganization,
  useUnsuspendOrganization,
} from "@/hooks/use-admin-organizations";
import { useOrganizationErrorMessage } from "./use-organization-error-message";
import type { OrganizationDetailDto, OrganizationDisplayField } from "@/types/admin";

export type OrganizationAction = "suspend" | "unsuspend" | "reassign" | "removeDisplay";

const DISPLAY_FIELDS: readonly OrganizationDisplayField[] = ["DISPLAY_NAME", "LOGO", "DESCRIPTION"];

/** Display fields that still hold content an admin can take down. */
export function removableDisplayFields(organization: OrganizationDetailDto): OrganizationDisplayField[] {
  return DISPLAY_FIELDS.filter((field) => {
    if (field === "DISPLAY_NAME") return organization.display_name !== organization.legal_name;
    if (field === "LOGO") return organization.logo_url !== null;
    return organization.description !== null;
  });
}

/** Existing Quản lý tổ chức who can become the representative (business rule 5.4). */
export function representativeCandidates(organization: OrganizationDetailDto) {
  return organization.members.filter((member) => member.role === "ORG_MANAGER" && !member.is_representative);
}

interface OrganizationActionDialogsProps {
  organization: OrganizationDetailDto;
  action: OrganizationAction | null;
  onClose: () => void;
  /** Called after the action succeeded, with the message to show on the page. */
  onDone: (message: string) => void;
}

/** The four confirmation dialogs of TASK 13.3; at most one is open. */
export function OrganizationActionDialogs({ organization, action, onClose, onDone }: OrganizationActionDialogsProps) {
  const t = useTranslations("AdminOrganizationDetail.dialogs");
  const tDone = useTranslations("AdminOrganizationDetail.done");
  const suspend = useSuspendOrganization();
  const unsuspend = useUnsuspendOrganization();
  const reassign = useReassignRepresentative();
  const removeDisplay = useRemoveDisplayContent();
  const describeError = useOrganizationErrorMessage();

  const id = organization.id;
  const name = organization.legal_name;
  // Catalog confirms how many events the suspension paused; until then (or without events) it is unknown.
  const lastSuspension = [...organization.status_history].reverse().find((change) => change.action === "SUSPEND");
  const pausedCount = lastSuspension?.sales_sync?.event_count ?? null;
  const candidates: ConfirmReasonOption[] = representativeCandidates(organization).map((member) => ({
    id: member.account_id,
    label: `${member.name} (${member.email})`,
  }));
  const fieldOptions: ConfirmReasonOption[] = removableDisplayFields(organization).map((field) => ({
    id: field,
    label: t(`removeDisplay.fields.${field}`, {
      value: field === "DISPLAY_NAME" ? organization.display_name : (organization.description ?? ""),
    }),
  }));

  return (
    <>
      <AdminConfirmDialog
        isOpen={action === "suspend"}
        onClose={onClose}
        title={t("suspend.title", { name })}
        consequences={[
          organization.on_sale_event_count === null
            ? t("suspend.onSaleUnknown")
            : t("suspend.onSale", { count: organization.on_sale_event_count }),
          t("suspend.tickets"),
          t("suspend.noNewEvents"),
          t("suspend.settlements"),
        ]}
        note={{ label: t("suspend.note"), required: true }}
        confirmLabel={t("suspend.confirm")}
        pendingLabel={t("suspend.pending")}
        tone="danger"
        describeError={describeError}
        onConfirm={async ({ note }) => {
          await suspend.mutateAsync({ id, reason: note });
          onDone(tDone("suspend"));
        }}
      />
      <AdminConfirmDialog
        isOpen={action === "unsuspend"}
        onClose={onClose}
        title={t("unsuspend.title", { name })}
        consequences={[
          pausedCount === null ? t("unsuspend.resumeUnknown") : t("unsuspend.resume", { count: pausedCount }),
          t("unsuspend.newEvents"),
        ]}
        note={{ label: t("unsuspend.note"), required: true }}
        confirmLabel={t("unsuspend.confirm")}
        pendingLabel={t("unsuspend.pending")}
        tone="primary"
        describeError={describeError}
        onConfirm={async ({ note }) => {
          await unsuspend.mutateAsync({ id, reason: note });
          onDone(tDone("unsuspend"));
        }}
      />
      <AdminConfirmDialog
        isOpen={action === "reassign"}
        onClose={onClose}
        title={t("reassign.title", { name })}
        consequences={[
          ...(organization.representative ? [t("reassign.current", { name: organization.representative.name })] : []),
          t("reassign.duty"),
          t("reassign.evidence"),
        ]}
        reasonOptions={candidates}
        reasonLabel={t("reassign.legend")}
        reasonRequiredMessage={t("reassign.required")}
        note={{ label: t("reassign.note"), required: true }}
        confirmLabel={t("reassign.confirm")}
        pendingLabel={t("reassign.pending")}
        tone="primary"
        describeError={describeError}
        onConfirm={async ({ reasonId, note }) => {
          if (!reasonId) return;
          await reassign.mutateAsync({ id, accountId: reasonId, note });
          const chosen = organization.members.find((member) => member.account_id === reasonId);
          onDone(tDone("reassign", { name: chosen?.name ?? "" }));
        }}
      />
      <AdminConfirmDialog
        isOpen={action === "removeDisplay"}
        onClose={onClose}
        title={t("removeDisplay.title", { name })}
        consequences={[t("removeDisplay.public"), t("removeDisplay.fallback"), t("removeDisplay.organizer")]}
        reasonOptions={fieldOptions}
        reasonLabel={t("removeDisplay.legend")}
        reasonRequiredMessage={t("removeDisplay.required")}
        note={{ label: t("removeDisplay.note"), required: true }}
        confirmLabel={t("removeDisplay.confirm")}
        pendingLabel={t("removeDisplay.pending")}
        tone="danger"
        describeError={describeError}
        onConfirm={async ({ reasonId, note }) => {
          const field = DISPLAY_FIELDS.find((item) => item === reasonId);
          if (!field) return;
          await removeDisplay.mutateAsync({ id, field, reason: note });
          onDone(tDone("removeDisplay"));
        }}
      />
    </>
  );
}
