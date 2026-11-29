"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useOrgWorkspace } from "@/components/organization/org-workspace-context";
import { downloadAttendeeCsv, downloadFileFromUrl } from "@/lib/organization/attendees-csv";
import {
    exportOrgAttendees,
    loadOrgAttendees,
} from "@/services/org-attendees-service";
import type { OrgAttendeeDto, OrgAttendeeFilters } from "@/types/org-attendees";
import { useDebouncedValue } from "./use-debounce";

/** Filter/page state and export share one scoped selection; membership changes invalidate access. */
export function useOrgAttendees(eventId: string, initialSessionId: string) {
    const { membership } = useOrgWorkspace();
    const [selection, setSelection] = useState({
        filters: {
            sessionId: initialSessionId,
            ticketClassId: "",
            status: "",
            orderCode: "",
        } as OrgAttendeeFilters,
        page: 1,
    });
    const debouncedOrderCode = useDebouncedValue(
        selection.filters.orderCode,
        250,
    );
    const filters = { ...selection.filters, orderCode: debouncedOrderCode };
    const isSearchPending = debouncedOrderCode !== selection.filters.orderCode;
    const query = useQuery({
        queryKey: [
            "org",
            "attendees",
            eventId,
            membership.membershipId,
            membership.role,
            filters,
            selection.page,
        ],
        queryFn: ({ signal }) =>
            loadOrgAttendees(eventId, filters, selection.page, signal),
        enabled: Boolean(filters.sessionId) && !isSearchPending,
        retry: false,
    });
    const exportMutation = useMutation({
        mutationFn: async ({
            headers,
            formatRow,
        }: {
            headers: string[];
            formatRow: (ticket: OrgAttendeeDto) => string[];
        }) => {
            const response = await exportOrgAttendees(eventId, filters);
            if (response.downloadUrl) {
                downloadFileFromUrl(response.fileName, response.downloadUrl);
            } else if (response.rows) {
                downloadAttendeeCsv(
                    response.fileName,
                    headers,
                    response.rows,
                    formatRow,
                );
            }
            return response.rowCount;
        },
    });
    function updateFilter<Key extends keyof OrgAttendeeFilters>(
        key: Key,
        value: OrgAttendeeFilters[Key],
    ) {
        exportMutation.reset();
        setSelection((previous) => ({
            page: 1,
            filters: { ...previous.filters, [key]: value },
        }));
    }
    function resetFilters() {
        exportMutation.reset();
        setSelection((previous) => ({
            page: 1,
            filters: {
                ...previous.filters,
                ticketClassId: "",
                status: "",
                orderCode: "",
            },
        }));
    }
    return {
        query,
        exportMutation,
        filters: selection.filters,
        page: selection.page,
        isSearchPending,
        updateFilter,
        resetFilters,
        setPage: (page: number) =>
            setSelection((previous) => ({ ...previous, page })),
    };
}
