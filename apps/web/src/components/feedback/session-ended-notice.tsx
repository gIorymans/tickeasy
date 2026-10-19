"use client";

import { useSearchParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { AUTH_REASON_PARAM } from "@/config/routes";
import { SUPPORT_CONTACT } from "@/config/site";
import { parseSessionEndReason } from "@/lib/auth/session-end-reason";
import { cn } from "@/lib/cn";

interface AuthNoticeProps {
  tone: "info" | "danger";
  message: string;
  /** Adds the support email and phone, for a locked account (business rule 2.3). */
  showSupport?: boolean;
}

/** Notice block of the sign-in screen: session ended, wrong credentials, locked account. */
export function AuthNotice({ tone, message, showSupport = false }: AuthNoticeProps) {
  const tFooter = useTranslations("Footer");
  return (
    <div
      role="alert"
      className={cn(
        "p-lg text-body-sm text-ink",
        tone === "danger" ? "bg-danger-surface" : "bg-info-surface",
      )}
    >
      <p>{message}</p>
      {showSupport && SUPPORT_CONTACT.email && (
        <p className="mt-xs">
          {tFooter("supportEmail")}:{" "}
          <a href={`mailto:${SUPPORT_CONTACT.email}`} className="underline underline-offset-4">
            {SUPPORT_CONTACT.email}
          </a>
        </p>
      )}
      {showSupport && SUPPORT_CONTACT.phone && (
        <p className="mt-xs">
          {tFooter("supportPhone")}:{" "}
          <a href={`tel:${SUPPORT_CONTACT.phone}`} className="underline underline-offset-4">
            {SUPPORT_CONTACT.phone}
          </a>
        </p>
      )}
    </div>
  );
}

/**
 * Explains on the sign-in screen why the buyer was signed out
 * (session expired, password changed elsewhere, account locked).
 */
export function SessionEndedNotice() {
  const t = useTranslations("SessionEnded");
  const searchParams = useSearchParams();
  const reason = parseSessionEndReason(searchParams.get(AUTH_REASON_PARAM));

  if (!reason) return null;

  const isLocked = reason === "locked";
  return <AuthNotice tone={isLocked ? "danger" : "info"} message={t(reason)} showSupport={isLocked} />;
}
