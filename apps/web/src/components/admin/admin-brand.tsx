import { useTranslations } from "next-intl";
import { ADMIN_ROUTES } from "@/config/admin-routes";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";

/**
 * Tickeasy logo (`logo-mark`, the only use of `marker-strong`) and the `environment-tag`
 * "Quản trị nền tảng", always visible so the admin never mistakes this tab for a buyer tab.
 * Below 768px the word mark is hidden to make room for the search field; the tag stays.
 * @param linked false where there is no admin home to go to (403, sign-in redirect)
 */
export function AdminBrand({ linked = true }: { linked?: boolean }) {
  const t = useTranslations("AdminShell");
  const logo = (
    <>
      <span
        aria-hidden
        className="inline-flex size-admin-xl shrink-0 items-center justify-center rounded-admin-sm bg-admin-marker-strong text-admin-label-md text-admin-on-marker"
      >
        T
      </span>
      <span className="text-admin-title-sm text-admin-ink max-md:sr-only">Tickeasy</span>
    </>
  );
  const logoClass = "inline-flex shrink-0 items-center gap-admin-sm rounded-admin-sm";

  return (
    <div className="flex min-w-0 shrink-0 items-center gap-admin-sm">
      {linked ? (
        <Link href={ADMIN_ROUTES.inbox} aria-label={t("homeLink")} className={cn(logoClass, "min-h-admin-tap-min")}>
          {logo}
        </Link>
      ) : (
        <span className={logoClass}>{logo}</span>
      )}
      <span className="shrink-0 rounded-admin-sm bg-admin-ink px-[6px] py-admin-xs text-admin-label-sm whitespace-nowrap text-admin-on-ink">
        {t("environment")}
      </span>
    </div>
  );
}
