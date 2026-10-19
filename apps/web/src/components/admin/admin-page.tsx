import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import type { AdminPageKey } from "@/config/admin-routes";
import { cn } from "@/lib/cn";

/** Content area of an admin page: canvas, 16/24px margins, at most 1600px wide (ADMIN_DESIGN.md Layout). */
export function AdminPage({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-admin-content-max flex-col gap-admin-xl px-admin-margin-mobile py-admin-xl md:px-admin-margin-desktop",
        className,
      )}
    >
      {children}
    </div>
  );
}

interface AdminPageHeaderProps {
  title: string;
  /** One line of figures under the title, e.g. "12 hồ sơ chờ, 3 quá hạn". */
  description?: string;
}

/** `page-header`: the page title (`title-lg`, once per page) and an optional figure line. */
export function AdminPageHeader({ title, description }: AdminPageHeaderProps) {
  return (
    <header className="flex flex-col gap-admin-xs">
      <h1 className="text-admin-title-lg text-admin-ink">{title}</h1>
      {description && <p className="text-admin-body-md text-admin-ink-muted">{description}</p>}
    </header>
  );
}

/**
 * Honest placeholder for an admin screen owned by a later task, so the navigation never leads to
 * a dead end or a fake screen.
 */
export function AdminPendingPage({ pageKey }: { pageKey: AdminPageKey | "userDetail" | "organizationDetail" }) {
  const tPages = useTranslations("AdminPages");
  const t = useTranslations("AdminPending");
  return (
    <AdminPage>
      <AdminPageHeader title={tPages(pageKey)} />
      <p className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg text-admin-body-md text-admin-ink-muted">
        {t("body")}
      </p>
    </AdminPage>
  );
}

interface AdminMessageProps {
  title: string;
  body: string;
  action?: ReactNode;
}

/** Page-level message of the admin area (403, 404): title, one sentence, one next step. */
export function AdminMessage({ title, body, action }: AdminMessageProps) {
  return (
    <section className="flex max-w-admin-form-max flex-col items-start gap-admin-lg">
      <h1 className="text-admin-title-lg text-admin-ink">{title}</h1>
      <p className="text-admin-body-md text-admin-ink-muted">{body}</p>
      {action}
    </section>
  );
}
