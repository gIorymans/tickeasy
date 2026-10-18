"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { Container } from "@/components/layout/container";
import { DateStub } from "@/components/events/date-stub";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import {
  countActiveSessions,
  EVENT_STATE_TONE,
  pickStubSession,
} from "@/lib/organization/event-state";
import type { OrgEvent } from "@/types/organization";
import { useOrgWorkspace } from "../org-workspace-context";
import { StatusTag } from "../ui/status-tag";
import { EventPrimaryAction } from "./event-primary-action";

/**
 * Head of every event profile tab (`event-header`): date stub of the nearest session with
 * "+N suất", the name on at most two lines, the status tag, the venue line and the one main action.
 */
export function EventHeader({ event }: { event: OrgEvent }) {
  const t = useTranslations("EventProfile");
  const { can } = useOrgWorkspace();
  const { describeDate, formatRateBp } = useOrgFormatters();
  // Fixed for the lifetime of the header so the stub does not jump while the page is open.
  const [now] = useState(() => new Date());

  const stubSession = pickStubSession(event, now);
  const activeSessionCount = countActiveSessions(event);
  const showFee = can("viewFinance") && event.feeRateBp !== null && event.feeLockedAt !== null;

  const meta = [
    event.venueName,
    event.cityName,
    t("sessionCount", { count: activeSessionCount }),
    showFee &&
      t("feeLocked", {
        rate: formatRateBp(event.feeRateBp ?? 0),
        date: describeDate(event.feeLockedAt ?? "").shortDate,
      }),
  ].filter(Boolean);

  return (
    <div className="bg-surface">
      <Container width="workspace" className="flex flex-col gap-lg py-lg md:flex-row md:items-start md:gap-xl md:py-xl">
        <div className="flex min-w-0 flex-1 items-start gap-lg">
          {stubSession && (
            <DateStub
              date={describeDate(stubSession.startsAt)}
              extraSessionCount={Math.max(activeSessionCount - 1, 0)}
            />
          )}
          <div className="flex min-w-0 flex-1 flex-col items-start gap-sm">
            <h1
              className="line-clamp-2 text-headline-lg break-words text-ink"
              title={event.name}
            >
              {event.name}
            </h1>
            <StatusTag tone={EVENT_STATE_TONE[event.state]}>{t(`state.${event.state}`)}</StatusTag>
            <p className="text-body-sm break-words text-ink-subtle">{meta.join(" · ")}</p>
          </div>
        </div>
        <EventPrimaryAction event={event} />
      </Container>
    </div>
  );
}
