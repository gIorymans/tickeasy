"use client";

import { useTranslations } from "next-intl";
import { AdminConfirmDialog } from "@/components/admin/ui/admin-confirm-dialog";
import { adminOrganizationPath } from "@/config/admin-routes";
import { useLockUser, useUnlockUser } from "@/hooks/use-admin-users";
import { Link } from "@/i18n/navigation";
import type { UserDetailDto } from "@/types/admin";
import { userName } from "./user-cells";
import { useUserErrorMessage } from "./use-user-error-message";

export type UserAction = "lock" | "unlock";

interface UserStatusDialogsProps {
  user: UserDetailDto;
  action: UserAction | null;
  onClose: () => void;
  onDone: (message: string) => void;
}

/** Lock and unlock confirmations of TASK 14.3; both require a reason. */
export function UserStatusDialogs({ user, action, onClose, onDone }: UserStatusDialogsProps) {
  const t = useTranslations("AdminUserDetail.dialogs");
  const tDone = useTranslations("AdminUserDetail.done");
  const tDetail = useTranslations("AdminUserDetail");
  const tRole = useTranslations("AdminOrganizationDetail.members.roles");
  const lock = useLockUser();
  const unlock = useUnlockUser();
  const describeError = useUserErrorMessage();
  const name = userName(user) ?? user.email;
  const membership = user.membership;

  const lockConsequences = [
    t("lock.access"),
    user.valid_ticket_count === null
      ? t("lock.tickets")
      : `${t("lock.tickets")} ${t("lock.ticketCount", { count: user.valid_ticket_count })}`,
  ];
  if (membership) {
    lockConsequences.push(
      t("lock.membership", { role: tRole(membership.role), organization: membership.organization_name }),
    );
  }

  return (
    <>
      <AdminConfirmDialog
        isOpen={action === "lock"}
        onClose={onClose}
        title={t("lock.title", { name })}
        consequences={[
          ...lockConsequences,
          ...(membership?.is_representative
            ? [
                <span key="representative" className="font-medium">
                  {t("lock.representative", { organization: membership.organization_name })}{" "}
                  <Link
                    href={adminOrganizationPath(membership.organization_id)}
                    className="underline underline-offset-4 hover:no-underline"
                  >
                    {tDetail("openOrganization")}
                  </Link>
                </span>,
              ]
            : []),
        ]}
        note={{ label: t("lock.note"), required: true }}
        confirmLabel={t("lock.confirm")}
        pendingLabel={t("lock.pending")}
        tone="danger"
        describeError={describeError}
        onConfirm={async ({ note }) => {
          await lock.mutateAsync({ id: user.id, reason: note });
          onDone(tDone("lock"));
        }}
      />
      <AdminConfirmDialog
        isOpen={action === "unlock"}
        onClose={onClose}
        title={t("unlock.title", { name })}
        consequences={[
          t("unlock.access"),
          ...(membership
            ? [t("unlock.membership", { role: tRole(membership.role), organization: membership.organization_name })]
            : []),
        ]}
        note={{ label: t("unlock.note"), required: true }}
        confirmLabel={t("unlock.confirm")}
        pendingLabel={t("unlock.pending")}
        tone="primary"
        describeError={describeError}
        onConfirm={async ({ note }) => {
          await unlock.mutateAsync({ id: user.id, reason: note });
          onDone(tDone("unlock"));
        }}
      />
    </>
  );
}
