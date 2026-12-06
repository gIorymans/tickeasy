import Image from "next/image";
import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import type { OrgMembership } from "@/types/organization";

/** Organization logo, or its initial on ink when no logo was uploaded. 32px, square like a stamp. */
export function OrgLogo({ membership, className }: { membership: OrgMembership; className?: string }) {
  const t = useTranslations("OrgHeader");
  const { displayName, logoUrl } = membership.organization;

  if (logoUrl) {
    return (
      <Image
        src={logoUrl}
        alt={t("orgLogo", { name: displayName })}
        // Drawn at 32px, but fetched at 128px (256px on 2x screens): a 32px source blurs under
        // browser zoom or high-density displays, and a logo this small costs little to over-fetch.
        width={128}
        height={128}
        quality={90}
        className={cn("size-2xl shrink-0 rounded-sm object-cover", className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-2xl shrink-0 items-center justify-center rounded-sm bg-ink text-label-md text-on-ink",
        className,
      )}
    >
      {displayName.trim().charAt(0).toUpperCase()}
    </span>
  );
}

/** "Quản lý tổ chức", with "Người đại diện" appended for the legal representative. */
export function useRoleLabel(membership: OrgMembership): string {
  const t = useTranslations("OrgHeader");
  const role = t(`role.${membership.role}`);
  return membership.isRepresentative
    ? t("roleWithRepresentative", { role, representative: t("representative") })
    : role;
}

/** Logo, display name and the member's role, left of the organization header. */
export function OrgIdentity({ membership }: { membership: OrgMembership }) {
  const roleLabel = useRoleLabel(membership);

  return (
    <div className="flex min-w-0 items-center gap-sm">
      <OrgLogo membership={membership} />
      <div className="flex min-w-0 flex-col">
        <span className="truncate text-label-md text-ink" title={membership.organization.displayName}>
          {membership.organization.displayName}
        </span>
        <span className="truncate text-label-sm text-ink-subtle">{roleLabel}</span>
      </div>
    </div>
  );
}
