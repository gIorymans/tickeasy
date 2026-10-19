import { useTranslations } from "next-intl";
import type { EventDateLabels } from "@/hooks/use-event-formatters";

interface DateStubProps {
  date: EventDateLabels;
  /** Upcoming sessions besides the one shown, rendered as "+N suất". */
  extraSessionCount: number;
}

/** Yellow date block of the nearest session (DESIGN.md `date-stub`), 64px wide. */
export function DateStub({ date, extraSessionCount }: DateStubProps) {
  const t = useTranslations("Events");

  return (
    <div className="flex w-4xl flex-col items-center gap-xs">
      <p className="flex w-full flex-col items-center gap-xs rounded-sm bg-primary py-sm text-center text-on-primary">
        <span className="text-stub-date">{date.day}</span>
        <span className="text-label-sm">{date.stubMeta}</span>
      </p>
      {extraSessionCount > 0 && (
        <p className="text-center text-label-sm text-ink-subtle">
          {t("extraSessions", { count: extraSessionCount })}
        </p>
      )}
    </div>
  );
}
