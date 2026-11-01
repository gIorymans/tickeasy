"use client";

import { Check } from "lucide-react";
import { useTranslations } from "next-intl";
import { Radio, RadioGroup } from "react-aria-components";
import { SaleStateTag } from "@/components/events/sale-state-tag";
import { useEventFormatters } from "@/hooks/use-event-formatters";
import { cn } from "@/lib/cn";
import type { SessionOption, SessionSaleState } from "@/lib/events/event-detail-state";
import { useEventPurchase } from "./event-purchase-context";
import { SESSIONS_SECTION_ID } from "./section-ids";

/** More sessions than this are grouped under month headings (DESIGN.md `session-row`). */
const MAX_UNGROUPED_SESSIONS = 6;

interface SessionGroup {
  key: string;
  label: string | null;
  sessions: SessionOption[];
}

function useSessionGroups(sessions: SessionOption[]): SessionGroup[] {
  const { describeDate } = useEventFormatters();
  if (sessions.length <= MAX_UNGROUPED_SESSIONS) {
    return [{ key: "all", label: null, sessions }];
  }
  const groups: SessionGroup[] = [];
  for (const session of sessions) {
    const date = describeDate(session.startsAt);
    const last = groups.at(-1);
    if (last && last.key === date.monthKey) last.sessions.push(session);
    else groups.push({ key: date.monthKey, label: date.monthYear, sessions: [session] });
  }
  return groups;
}

/** Availability in words; stock problems use the status tags, "Còn vé" stays plain text. */
function SessionStateLabel({ state, isSelected }: { state: SessionSaleState; isSelected: boolean }) {
  const t = useTranslations("EventDetail");
  if (state === "CANCELLED" || state === "SALE_PAUSED" || state === "SOLD_OUT") {
    return <SaleStateTag state={state} />;
  }
  if (state === "UNKNOWN") return null;
  if (state === "LOW_STOCK") {
    return (
      <span className="inline-flex items-center rounded-sm bg-warning-surface px-[6px] py-xs text-label-sm text-warning">
        {t("sessionState.LOW_STOCK")}
      </span>
    );
  }
  return (
    <span className={cn("text-label-md", isSelected ? "text-on-ink" : "text-ink-muted")}>
      {t("sessionState.AVAILABLE")}
    </span>
  );
}

function SessionRow({ session }: { session: SessionOption }) {
  const t = useTranslations("EventDetail");
  const { formatDateTime } = useEventFormatters();

  return (
    <Radio
      value={session.id}
      isDisabled={!session.isSelectable}
      className={({ isSelected, isDisabled }) =>
        cn(
          "flex min-h-tap-min items-center justify-between gap-md rounded-sm p-lg transition-colors duration-120 ease-out",
          // The native radio is visually hidden, so the focus ring is drawn on the row.
          "data-[focus-visible]:outline-solid data-[focus-visible]:outline-2 data-[focus-visible]:outline-offset-2 data-[focus-visible]:outline-info",
          isSelected ? "bg-ink text-on-ink" : "bg-surface text-ink",
          isDisabled ? "cursor-not-allowed" : "cursor-pointer",
        )
      }
    >
      {({ isSelected }) => (
        <>
          <span className="flex min-w-0 flex-col gap-xs">
            <span className={cn("text-stub-meta", !session.isSelectable && "text-ink-muted")}>
              {formatDateTime(session.startsAt)}
            </span>
            {session.state === "CANCELLED" && (
              <span className="text-body-sm text-ink-muted">{t("sessionCancelledNote")}</span>
            )}
          </span>
          <span className="flex shrink-0 items-center gap-sm">
            {isSelected && (
              <>
                <Check aria-hidden size={20} strokeWidth={1.75} />
                <span className="sr-only">{t("sessionSelected")}</span>
              </>
            )}
            <SessionStateLabel state={session.state} isSelected={isSelected} />
          </span>
        </>
      )}
    </Radio>
  );
}

/**
 * Schedule of upcoming sessions, placed before the description. Sessions that cannot be
 * booked stay visible and disabled with their status as the reason.
 */
export function SessionList() {
  const t = useTranslations("EventDetail");
  const { sessions, selectedSessionId, selectSession } = useEventPurchase();
  const groups = useSessionGroups(sessions);

  return (
    <section aria-labelledby={SESSIONS_SECTION_ID} className="flex flex-col gap-lg">
      <div className="flex flex-wrap items-baseline justify-between gap-x-md gap-y-xs">
        <h2
          id={SESSIONS_SECTION_ID}
          className="scroll-mt-[calc(var(--spacing-4xl)+var(--spacing-lg))] text-headline-md text-ink"
        >
          {t("sessionsHeading")}
        </h2>
        {sessions.length > 0 && (
          <p className="text-body-sm text-ink-subtle">{t("sessionsCount", { count: sessions.length })}</p>
        )}
      </div>

      {sessions.length === 0 ? (
        <p className="text-body-md text-ink-muted">{t("noUpcomingSessions")}</p>
      ) : (
        <RadioGroup
          aria-labelledby={SESSIONS_SECTION_ID}
          value={selectedSessionId}
          onChange={selectSession}
          className="flex flex-col gap-xl"
        >
          {groups.map((group) => (
            <div key={group.key} className="flex flex-col gap-sm">
              {group.label && <h3 className="text-label-lg text-ink">{group.label}</h3>}
              {group.sessions.map((session) => (
                <SessionRow key={session.id} session={session} />
              ))}
            </div>
          ))}
        </RadioGroup>
      )}
    </section>
  );
}
