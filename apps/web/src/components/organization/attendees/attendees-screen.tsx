"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useState } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useOrgAttendees } from "@/hooks/use-org-attendees";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import type { OrgAttendeesData } from "@/types/org-attendees";
import { useProfileEvent } from "../event-profile/event-profile-context";
import { AttendeesFilters } from "./attendees-filters";
import { AttendeesTable, useAttendeeColumns } from "./attendees-table";
import { AttendeesState } from "./attendees-state";
import { useAttendeesCopy } from "./attendees-copy";

/** Event-scoped attendee lookup and full filtered CSV export with masked contacts only. */
export function AttendeesScreen() {
    const event = useProfileEvent();
    const t = useAttendeesCopy();
    const apiMessage = useApiErrorMessage();
    const f = useOrgFormatters();
    const state = useOrgAttendees(event.id, event.sessions[0]?.id ?? "");
    const { query, exportMutation, isSearchPending } = state;
    const { headers, formatRow } = useAttendeeColumns();
    // Preserve the filter options while a new filtered page is loading or fails.
    const [cachedClasses, setCachedClasses] = useState<
        OrgAttendeesData["ticket_classes"]
    >([]);
    if (query.data && query.data.data.ticket_classes !== cachedClasses)
        setCachedClasses(query.data.data.ticket_classes);
    const loading = query.isPending || isSearchPending;
    const total = query.data?.meta.total ?? 0;
    const hasFilters = Boolean(
        state.filters.ticketClassId ||
        state.filters.status ||
        state.filters.orderCode,
    );
    const canExport =
        !loading && !query.isError && total > 0 && !exportMutation.isPending;
    if (!event.sessions.length)
        return (
            <section className="flex flex-col gap-lg">
                <h2 className="text-headline-md">{t.title}</h2>
                <p>{t.noSession}</p>
            </section>
        );
    return (
        <section
            aria-labelledby="attendees-title"
            className="flex min-w-0 flex-col gap-xl"
        >
            <header className="flex flex-wrap items-start justify-between gap-lg">
                <div className="flex flex-col gap-sm">
                    <h2 id="attendees-title" className="text-headline-md">
                        {t.title}
                    </h2>
                    <p className="text-body-sm text-ink-muted">{t.intro}</p>
                </div>
                <div className="flex flex-col items-start gap-sm md:items-end">
                    <Button
                        variant="secondary"
                        size="compact"
                        disabled={!canExport}
                        aria-describedby="attendees-export-scope attendees-privacy"
                        onClick={() =>
                            exportMutation.mutate({ headers, formatRow })
                        }
                    >
                        <Download aria-hidden size={20} strokeWidth={1.75} />
                        {exportMutation.isPending ? t.exporting : t.export}
                    </Button>
                    <p
                        id="attendees-export-scope"
                        className="text-body-sm text-ink-subtle"
                    >
                        {t.exportScope}
                    </p>
                </div>
            </header>
            <p id="attendees-privacy" className="text-body-sm text-ink-muted">
                {t.privacy}
            </p>
            <AttendeesFilters
                event={event}
                filters={state.filters}
                ticketClasses={cachedClasses}
                disabled={exportMutation.isPending}
                updateFilter={state.updateFilter}
                resetFilters={state.resetFilters}
            />
            <div
                aria-live="polite"
                aria-atomic="true"
                className={
                    exportMutation.isPending || exportMutation.isSuccess
                        ? undefined
                        : "sr-only"
                }
            >
                {exportMutation.isPending && (
                    <p className="text-body-sm text-ink-muted">{t.exporting}</p>
                )}
                {exportMutation.isSuccess && (
                    <p className="text-body-sm">
                        {t.exported} {f.formatCount(exportMutation.data)}{" "}
                        {t.tickets}.
                    </p>
                )}
            </div>
            {exportMutation.isError && (
                <p
                    role="alert"
                    className="bg-danger-surface p-lg text-body-sm text-danger"
                >
                    {apiMessage(exportMutation.error) ?? t.exportError}
                </p>
            )}
            {loading || query.isError ? (
                <AttendeesState
                    loading={loading}
                    retry={() => void query.refetch()}
                    retrying={query.isFetching}
                />
            ) : total === 0 ? (
                <div className="flex flex-col items-start gap-lg bg-surface p-lg md:p-xl">
                    <p className="text-body-sm">
                        {hasFilters ? t.noResults : t.empty}
                    </p>
                    <p className="text-body-sm text-ink-subtle">{t.noExport}</p>
                    <Button
                        variant="secondary"
                        size="compact"
                        disabled={query.isFetching}
                        onClick={
                            hasFilters
                                ? state.resetFilters
                                : () => void query.refetch()
                        }
                    >
                        {hasFilters ? t.clear : t.reload}
                    </Button>
                </div>
            ) : (
                query.data && (
                    <AttendeesTable
                        tickets={query.data.data.tickets}
                        page={state.page}
                        total={total}
                        setPage={state.setPage}
                        disabled={exportMutation.isPending}
                    />
                )
            )}
        </section>
    );
}
