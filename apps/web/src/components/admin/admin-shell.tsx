"use client";

import { useTranslations } from "next-intl";
import { useEffect, type ReactNode } from "react";
import { MAIN_CONTENT_ID } from "@/components/layout/layout-constants";
import { ROUTES } from "@/config/routes";
import { useAdminAccess } from "@/hooks/use-admin-session";
import { useLogout } from "@/hooks/use-logout";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import { buildLoginPath } from "@/lib/auth/return-url";
import { AdminAppBar, AdminBareAppBar } from "./admin-app-bar";
import { AdminNav } from "./admin-nav";
import { AdminMessage, AdminPage } from "./admin-page";
import { AdminShellSkeleton } from "./admin-shell-skeleton";
import { adminButtonVariants } from "./ui/admin-button-variants";
import { AdminNotice } from "./ui/admin-notice";
import { useAdminErrorMessage } from "@/components/admin/ui/use-admin-error-message";

/**
 * Route guard and chrome of the admin area. Only platform admins get the app bar, the sidebar and
 * the page; other accounts get the 403 page. Signed-out visitors go to sign-in with a way back
 * (the proxy already redirects when there is no session cookie); an expired or revoked session
 * is sent to sign-in with its reason by the global session watcher.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const describeError = useAdminErrorMessage();
  const t = useTranslations("AdminAccess");
  const pathname = usePathname();
  const router = useRouter();
  const access = useAdminAccess(pathname);
  const logout = useLogout(ROUTES.login);

  useEffect(() => {
    if (access.status === "signedOut") {
      router.replace(buildLoginPath(`${pathname}${window.location.search}`));
    }
  }, [access.status, pathname, router]);

  switch (access.status) {
    case "loading":
      return <AdminShellSkeleton />;
    case "signedOut":
    case "sessionEnded":
      return (
        <AdminBareShell pathname={pathname}>
          <p role="status" className="text-admin-body-md text-admin-ink-muted">
            {access.status === "signedOut" ? t("toLogin") : t("sessionEnded")}
          </p>
        </AdminBareShell>
      );
    case "forbidden":
      return (
        <AdminBareShell pathname={pathname}>
          <AdminMessage
            title={t("forbiddenTitle")}
            body={t("forbiddenBody")}
            action={
              <Link href={ROUTES.home} className={adminButtonVariants({ variant: "secondary" })}>
                {t("backToBuyer")}
              </Link>
            }
          />
        </AdminBareShell>
      );
    case "error":
      return (
        <AdminBareShell pathname={pathname}>
          <AdminNotice
            tone="danger"
            message={describeError(access.error, t("loadFailed"))}
            action={
              <button type="button" onClick={access.retry} className={adminButtonVariants({ variant: "secondary" })}>
                {t("retry")}
              </button>
            }
          />
        </AdminBareShell>
      );
    case "granted":
      return (
        <div className="flex flex-1 flex-col">
          <AdminAppBar
            staff={access.staff}
            pathname={pathname}
            isLoggingOut={logout.isPending}
            onLogout={() => logout.mutate()}
          />
          {logout.isError && (
            <div className="px-admin-lg pt-admin-md">
              <AdminNotice tone="danger" message={describeError(logout.error, t("logoutFailed"))} />
            </div>
          )}
          <div className="flex flex-1">
            <aside className="sticky top-admin-app-bar hidden h-[calc(100dvh-var(--spacing-admin-app-bar))] w-admin-sidebar shrink-0 overflow-y-auto border-r border-admin-border bg-admin-surface xl:block">
              <AdminNav pathname={pathname} />
            </aside>
            <main id={MAIN_CONTENT_ID} className="min-w-0 flex-1">
              {children}
            </main>
          </div>
        </div>
      );
  }
}

/** Shell without navigation for states where the admin area is not usable. */
function AdminBareShell({ pathname, children }: { pathname: string; children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col">
      <AdminBareAppBar pathname={pathname} />
      <main id={MAIN_CONTENT_ID} className="flex-1">
        <AdminPage>{children}</AdminPage>
      </main>
    </div>
  );
}
