"use client";

import { useTranslations } from "next-intl";

/** Progress or failure of signing out, shown under an account menu trigger. */
export function LogoutStatus({ isPending, isError }: { isPending: boolean; isError: boolean }) {
  const t = useTranslations("Header");
  if (!isPending && !isError) return null;

  return (
    <p
      role={isError ? "alert" : "status"}
      className="absolute top-full right-0 z-10 mt-xs w-[240px] rounded-md bg-surface p-md text-body-sm text-ink shadow-overlay"
    >
      {isPending ? t("loggingOut") : t("logoutFailed")}
    </p>
  );
}
