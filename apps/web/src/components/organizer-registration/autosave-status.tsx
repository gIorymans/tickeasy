"use client";

import { useTranslations } from "next-intl";
import type { AutosaveState } from "@/hooks/use-organizer-application";
import { useOrgFormatters } from "@/hooks/use-org-formatters";

/** "Đã lưu nháp lúc 14:02", or why the draft could not be saved with a way to retry. */
export function AutosaveStatus({ state, onRetry }: { state: AutosaveState; onRetry: () => void }) {
  const t = useTranslations("OrganizerRegistration");
  const { formatTime } = useOrgFormatters();

  if (state.status === "idle") return null;

  if (state.status === "failed") {
    return (
      <p role="status" className="flex flex-wrap items-center gap-xs text-body-sm text-danger">
        {t("autosave.failed")}
        <button type="button" onClick={onRetry} className="min-h-tap-min text-ink underline underline-offset-4">
          {t("autosave.retry")}
        </button>
      </p>
    );
  }

  return (
    <p role="status" className="text-body-sm text-ink-subtle tabular-nums">
      {state.status === "saving"
        ? t("autosave.saving")
        : t("autosave.saved", { time: formatTime(state.savedAt) })}
    </p>
  );
}
