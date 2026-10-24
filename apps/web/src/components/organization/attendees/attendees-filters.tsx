"use client";

import { useLocale } from "next-intl";
import { Button } from "@/components/ui/button";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import type {
    OrgAttendeeFilters,
    OrgAttendeesData,
} from "@/types/org-attendees";
import type { OrgEvent } from "@/types/organization";
import { useAttendeesCopy } from "./attendees-copy";

const INPUT =
    "h-tap-min w-full min-w-0 rounded-sm border border-border-strong bg-surface px-md text-body-md text-ink disabled:cursor-not-allowed disabled:bg-neutral";

/** Persistently labelled filters; changing any selection returns to the first page. */
export function AttendeesFilters({
    event,
    filters,
    ticketClasses,
    disabled,
    updateFilter,
    resetFilters,
}: {
    event: OrgEvent;
    filters: OrgAttendeeFilters;
    ticketClasses: OrgAttendeesData["ticket_classes"];
    disabled: boolean;
    updateFilter: <Key extends keyof OrgAttendeeFilters>(
        key: Key,
        value: OrgAttendeeFilters[Key],
    ) => void;
    resetFilters: () => void;
}) {
    const t = useAttendeesCopy();
    const f = useOrgFormatters();
    const locale = useLocale() === "en" ? "en" : "vi";
    const hasFilters = Boolean(
        filters.ticketClassId || filters.status || filters.orderCode,
    );
    return (
        <div className="flex flex-col gap-md bg-surface p-lg md:p-xl">
            <div className="grid min-w-0 gap-lg sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex min-w-0 flex-col gap-sm">
                    <label htmlFor="attendee-session" className="text-label-md">
                        {t.session}
                    </label>
                    <select
                        id="attendee-session"
                        className={INPUT}
                        value={filters.sessionId}
                        disabled={disabled}
                        onChange={(event) =>
                            updateFilter("sessionId", event.target.value)
                        }
                    >
                        {event.sessions.map((session) => (
                            <option key={session.id} value={session.id}>
                                {f.formatTableDateTime(session.startsAt)}
                                {session.status === "CANCELLED"
                                    ? ` · ${t.cancelledSession}`
                                    : session.status === "COMPLETED"
                                      ? ` · ${t.completedSession}`
                                      : ""}
                            </option>
                        ))}
                    </select>
                </div>
                <div className="flex min-w-0 flex-col gap-sm">
                    <label htmlFor="attendee-class" className="text-label-md">
                        {t.ticketClass}
                    </label>
                    <select
                        id="attendee-class"
                        className={INPUT}
                        value={filters.ticketClassId}
                        disabled={disabled}
                        onChange={(event) =>
                            updateFilter("ticketClassId", event.target.value)
                        }
                    >
                        <option value="">{t.allClasses}</option>
                        {ticketClasses.map((ticket) => (
                            <option key={ticket.id} value={ticket.id}>
                                {ticket.name[locale]}
                            </option>
                        ))}
                    </select>
                </div>
                <div className="flex min-w-0 flex-col gap-sm">
                    <label htmlFor="attendee-status" className="text-label-md">
                        {t.status}
                    </label>
                    <select
                        id="attendee-status"
                        className={INPUT}
                        value={filters.status}
                        disabled={disabled}
                        onChange={(event) =>
                            updateFilter(
                                "status",
                                event.target
                                    .value as OrgAttendeeFilters["status"],
                            )
                        }
                    >
                        <option value="">{t.allStatuses}</option>
                        {Object.entries(t.states).map(([state, label]) => (
                            <option key={state} value={state}>
                                {label}
                            </option>
                        ))}
                    </select>
                </div>
                <div className="flex min-w-0 flex-col gap-sm">
                    <label htmlFor="attendee-order" className="text-label-md">
                        {t.orderSearch}
                    </label>
                    <input
                        id="attendee-order"
                        type="search"
                        maxLength={100}
                        value={filters.orderCode}
                        disabled={disabled}
                        placeholder={t.orderPlaceholder}
                        onChange={(event) =>
                            updateFilter("orderCode", event.target.value)
                        }
                        className={INPUT}
                    />
                </div>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-sm">
                <p className="text-body-sm text-ink-subtle">{t.timezone}</p>
                {hasFilters && (
                    <Button
                        variant="tertiary"
                        size="compact"
                        disabled={disabled}
                        onClick={resetFilters}
                    >
                        {t.clear}
                    </Button>
                )}
            </div>
        </div>
    );
}
