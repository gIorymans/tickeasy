"use client";

import { useTranslations } from "next-intl";
import { useEffect, type ReactNode } from "react";
import { InlineError } from "@/components/feedback/inline-error";
import { Container } from "@/components/layout/container";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { MAIN_CONTENT_ID } from "@/components/layout/layout-constants";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { ROUTES } from "@/config/routes";
import { useOrgAccessChange } from "@/hooks/use-org-access-change";
import { useOrgMembership } from "@/hooks/use-org-membership";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { buildLoginPath } from "@/lib/auth/return-url";
import { cn } from "@/lib/cn";
import { canUseWebWorkspace, isOrganizationSuspended } from "@/lib/organization/permissions";
import { OrgMessage } from "./access-denied";
import { OrgHeader } from "./org-header";
import { ORG_HEADER_HEIGHT_CLASS } from "./org-layout";
import { RoleChangedNotice, SuspensionBanner } from "./org-notices";
import { OrgWorkspaceProvider } from "./org-workspace-context";
import { SkeletonBlock } from "./ui/skeleton-block";

/**
 * Route guard and chrome of the organization workspace. Signed-out visitors go to sign-in
 * (the proxy already redirects when there is no session cookie); accounts without a membership
 * go back to the buyer space; check-in staff are told to use the scanner app. Members get the
 * header, the suspension band and the role-change notice.
 */
export function OrgWorkspaceShell({ children }: { children: ReactNode }) {
  const t = useTranslations("OrgAccess");
  const tHeader = useTranslations("OrgHeader");
  const pathname = usePathname();
  const router = useRouter();
  const membershipQuery = useOrgMembership();
  const { data: membership, error } = membershipQuery;
  const { accessChange, dismissAccessChange } = useOrgAccessChange(membershipQuery, pathname);
  const needsSignIn =
    isApiError(error) &&
    (error.code === API_ERROR_CODES.unauthenticated ||
      error.code === API_ERROR_CODES.unauthorized ||
      error.code === API_ERROR_CODES.sessionExpired);
  const wasRemoved = accessChange === "removed";
  const isNotMember = membershipQuery.isSuccess && membership === null && !wasRemoved;

  useEffect(() => {
    if (needsSignIn) router.replace(buildLoginPath(`${pathname}${window.location.search}`));
    else if (isNotMember) router.replace(ROUTES.home);
  }, [isNotMember, needsSignIn, pathname, router]);

  if (membershipQuery.isPending) return <OrgShellSkeleton label={tHeader("loading")} />;

  if (needsSignIn || isNotMember) {
    return (
      <OrgBareShell>
        <p role="status" className="text-body-md text-ink-muted">
          {needsSignIn ? t("toLogin") : t("notMember")}
        </p>
      </OrgBareShell>
    );
  }

  if (membershipQuery.isError) {
    return (
      <OrgBareShell>
        <InlineError
          message={t("loadFailed")}
          action={
            <Button variant="secondary" size="compact" onClick={() => void membershipQuery.refetch()}>
              {t("retry")}
            </Button>
          }
        />
      </OrgBareShell>
    );
  }

  if (!membership) {
    return (
      <OrgBareShell>
        <OrgMessage title={t("removedTitle")} body={t("removedBody")} action={<SwitchToBuyerLink />} />
      </OrgBareShell>
    );
  }

  if (!canUseWebWorkspace(membership)) {
    return (
      <OrgBareShell>
        <OrgMessage
          title={t("checkinStaffTitle")}
          body={t("checkinStaffBody")}
          action={<SwitchToBuyerLink />}
        />
      </OrgBareShell>
    );
  }

  return (
    <OrgWorkspaceProvider membership={membership}>
      <OrgHeader membership={membership} pathname={pathname} />
      {isOrganizationSuspended(membership) && <SuspensionBanner membership={membership} />}
      {accessChange === "roleChanged" && (
        <RoleChangedNotice onDismiss={dismissAccessChange} />
      )}
      <main id={MAIN_CONTENT_ID} className="flex flex-1 flex-col">
        {children}
      </main>
    </OrgWorkspaceProvider>
  );
}

function SwitchToBuyerLink() {
  const t = useTranslations("OrgHeader");
  return (
    <ButtonLink href={ROUTES.home} variant="secondary" size="compact">
      {t("switchToBuyer")}
    </ButtonLink>
  );
}

/** Header without organization details, for states where there is no usable membership. */
function OrgBareShell({ children }: { children: ReactNode }) {
  const tHeader = useTranslations("Header");
  return (
    <>
      <header className="border-b border-border bg-surface">
        <Container width="workspace" className={cn("flex items-center justify-between gap-lg", ORG_HEADER_HEIGHT_CLASS)}>
          <Link
            href={ROUTES.home}
            aria-label={tHeader("homeLink")}
            className="inline-flex h-tap-min items-center rounded-sm text-headline-sm text-ink"
          >
            Tickeasy
          </Link>
          <LocaleSwitcher />
        </Container>
      </header>
      <main id={MAIN_CONTENT_ID} className="flex-1">
        <Container width="workspace" className="py-2xl">{children}</Container>
      </main>
    </>
  );
}

/** Static placeholder of the header and first content block while the membership loads. */
export function OrgShellSkeleton({ label }: { label: string }) {
  return (
    <div role="status" className="flex flex-1 flex-col">
      <span className="sr-only">{label}</span>
      <div className="border-b border-border bg-surface">
        <Container width="workspace" className={cn("flex items-center gap-lg", ORG_HEADER_HEIGHT_CLASS)}>
          <SkeletonBlock className="size-2xl" />
          <SkeletonBlock className="h-lg w-4xl" />
          <SkeletonBlock className="ml-auto size-2xl rounded-full" />
        </Container>
      </div>
      <Container width="workspace" className="flex flex-col gap-lg py-2xl">
        <SkeletonBlock className="h-2xl w-1/3" />
        <SkeletonBlock className="h-4xl" />
      </Container>
    </div>
  );
}
