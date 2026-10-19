import { Suspense, type ReactNode } from "react";
import { adminFontVariables } from "@/app/admin-fonts";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminShellSkeleton } from "@/components/admin/admin-shell-skeleton";
import { resolvePageLocale } from "@/i18n/page-locale";
import { cn } from "@/lib/cn";

/**
 * Platform admin chrome. `data-surface="admin"` and the IBM Plex font variables switch the page
 * background, text colour and fonts to ADMIN_DESIGN.md; the fonts load only on admin routes.
 * The role is read in the browser and the shell reads the pathname, so it renders behind a
 * static skeleton in the prerendered shell.
 */
export default async function AdminLayout({ children }: { children: ReactNode }) {
  await resolvePageLocale();
  return (
    <div data-surface="admin" className={cn(adminFontVariables, "flex flex-1 flex-col font-admin-sans")}>
      <Suspense fallback={<AdminShellSkeleton />}>
        <AdminShell>{children}</AdminShell>
      </Suspense>
    </div>
  );
}
