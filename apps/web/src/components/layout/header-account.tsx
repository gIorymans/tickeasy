"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { buttonVariants } from "@/components/ui/button-variants";
import { AUTH_PATH_PREFIXES, matchesPathPrefix, RETURN_URL_PARAM, ROUTES } from "@/config/routes";
import { useSession } from "@/hooks/use-session";
import { Link, usePathname } from "@/i18n/navigation";
import { buildAuthPath, buildLoginPath } from "@/lib/auth/return-url";
import { cn } from "@/lib/cn";
import { AccountMenu } from "./account-menu";
import { NotificationBell } from "./notification-bell";

function AccountLoading() {
  const t = useTranslations("Header");
  return (
    <span role="status" className="inline-flex size-tap-min items-center justify-center">
      <span aria-hidden className="size-2xl rounded-full bg-border" />
      <span className="sr-only">{t("accountLoading")}</span>
    </span>
  );
}

/**
 * Session-dependent part of the header: sign-in button, or bell and account menu.
 * The pathname (for the sign-in `returnUrl`) is unknown while prerendering a route with a
 * runtime param, so the loading placeholder stands in until it is.
 */
export function HeaderAccount() {
  return (
    <Suspense fallback={<AccountLoading />}>
      <HeaderAccountForCurrentPath />
    </Suspense>
  );
}

function HeaderAccountForCurrentPath() {
  const t = useTranslations("Header");
  const session = useSession();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  if (session.status === "loading") return <AccountLoading />;

  if (session.status === "guest") {
    // On the account screens themselves, keep the page the visitor originally came from.
    const onAuthPage = AUTH_PATH_PREFIXES.some((prefix) => matchesPathPrefix(pathname, prefix));
    return (
      <Link
        href={
          onAuthPage
            ? buildAuthPath(ROUTES.login, searchParams.get(RETURN_URL_PARAM))
            : buildLoginPath(pathname)
        }
        className={cn(buttonVariants({ variant: "secondary" }), "h-tap-min px-lg")}
      >
        {t("login")}
      </Link>
    );
  }

  return (
    <>
      <NotificationBell />
      <AccountMenu account={session.account} />
    </>
  );
}
