import { useTranslations } from "next-intl";
import { Suspense, type ReactNode } from "react";
import { resolvePageLocale } from "@/i18n/page-locale";
import { OrgShellSkeleton, OrgWorkspaceShell } from "@/components/organization/org-workspace-shell";

/**
 * Organization workspace chrome. The membership is read in the browser and the shell reads
 * the pathname, so it renders behind a static skeleton in the prerendered shell.
 */
export default async function OrgLayout({ children }: { children: ReactNode }) {
  await resolvePageLocale();
  return (
    <div className="flex flex-1 flex-col">
      <Suspense fallback={<OrgLayoutFallback />}>
        <OrgWorkspaceShell>{children}</OrgWorkspaceShell>
      </Suspense>
    </div>
  );
}

function OrgLayoutFallback() {
  const t = useTranslations("OrgHeader");
  return <OrgShellSkeleton label={t("loading")} />;
}
