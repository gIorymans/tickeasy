"use client";

import { useTranslations } from "next-intl";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import type { UserRowDto } from "@/types/admin";

/** Display name, then full name; null when the account has set neither. */
export function userName(user: Pick<UserRowDto, "display_name" | "full_name">): string | null {
  return user.display_name ?? user.full_name;
}

/** Name of the account, or a muted "Chưa đặt tên" so the cell is never blank. */
export function UserName({ user }: { user: UserRowDto }) {
  const t = useTranslations("AdminUsers");
  const name = userName(user);
  return name ? <>{name}</> : <span className="text-admin-ink-muted">{t("noName")}</span>;
}

export function UserSignInMethods({ user }: { user: UserRowDto }) {
  const t = useTranslations("AdminUsers.signInMethods");
  return <>{user.sign_in_methods.map((method) => t(method)).join(", ")}</>;
}

/** Organization and role, "Quản lý nền tảng" for platform staff, a dash otherwise. */
export function UserOrganization({ user }: { user: UserRowDto }) {
  const t = useTranslations("AdminUsers");
  const tRole = useTranslations("AdminOrganizationDetail.members.roles");
  if (user.is_platform_admin) return <AdminStatusTag tone="info" label={t("platformAdmin")} />;
  const membership = user.membership;
  if (!membership) return <span className="text-admin-ink-subtle">-</span>;
  return (
    <span className="flex min-w-0 flex-col">
      <span className="truncate">{membership.organization_name}</span>
      <span className="text-admin-body-sm text-admin-ink-muted">
        {tRole(membership.role)}
        {membership.is_representative && ` · ${t("representative")}`}
      </span>
    </span>
  );
}
