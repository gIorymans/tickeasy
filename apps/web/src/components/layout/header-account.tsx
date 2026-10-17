"use client";

import { useTranslations } from "next-intl";
import { buttonVariants } from "@/components/ui/button-variants";
import { matchesPathPrefix, ROUTES } from "@/config/routes";
import { useSession } from "@/hooks/use-session";
import { Link, usePathname } from "@/i18n/navigation";
import { buildLoginPath } from "@/lib/auth/return-url";
import { cn } from "@/lib/cn";
import { AccountMenu } from "./account-menu";
import { NotificationBell } from "./notification-bell";

/** Session-dependent part of the header: sign-in button, or bell and account menu. */
export function HeaderAccount() {
  const t = useTranslations("Header");
  const session = useSession();
  const pathname = usePathname();

  if (session.status === "loading") {
    return (
      <span role="status" className="inline-flex size-tap-min items-center justify-center">
        <span aria-hidden className="size-2xl rounded-full bg-border" />
        <span className="sr-only">{t("accountLoading")}</span>
      </span>
    );
  }

  if (session.status === "guest") {
    const onLoginPage = matchesPathPrefix(pathname, ROUTES.login);
    return (
      <Link
        href={onLoginPage ? ROUTES.login : buildLoginPath(pathname)}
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
