import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { AdminBareAppBar } from "./admin-app-bar";

/** Static placeholder block in `table-header`, no shimmer (ADMIN_DESIGN.md Motion). */
function Block({ className }: { className?: string }) {
  return <span aria-hidden className={cn("block rounded-admin-sm bg-admin-table-header", className)} />;
}

/**
 * Static placeholder of the admin chrome while the account's role loads: the app bar (logo and
 * environment tag are always shown), the sidebar from 1280px and the first content blocks.
 */
export function AdminShellSkeleton() {
  const t = useTranslations("AdminShell");
  return (
    <div role="status" className="flex flex-1 flex-col">
      <span className="sr-only">{t("loading")}</span>
      <AdminBareAppBar pathname={null} />
      <div className="flex flex-1">
        <div className="hidden w-admin-sidebar shrink-0 flex-col gap-admin-sm border-r border-admin-border bg-admin-surface p-admin-md xl:flex">
          {Array.from({ length: 8 }, (_, index) => (
            <Block key={index} className="h-admin-control" />
          ))}
        </div>
        <div className="mx-auto flex w-full max-w-admin-content-max flex-col gap-admin-xl px-admin-margin-mobile py-admin-xl md:px-admin-margin-desktop">
          <Block className="h-admin-2xl w-1/3" />
          <Block className="h-admin-3xl" />
        </div>
      </div>
    </div>
  );
}
