"use client";

import { useLocale } from "next-intl";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { formatDisplayCode } from "@/lib/format/display-code";
import { maskedAttendeeContact } from "@/lib/organization/attendees-csv";
import type { StatusTone } from "@/lib/organization/status-tone";
import type {
    AttendeeTicketStatus,
    OrgAttendeeDto,
} from "@/types/org-attendees";
import { ORG_BELOW_EVENT_TABS_TOP_CLASS } from "../org-layout";
import { DataTable, type DataTableColumn } from "../ui/data-table";
import { StatusTag } from "../ui/status-tag";
import { TablePagination } from "../ui/table-pagination";
import { useAttendeesCopy } from "./attendees-copy";

const STATUS_TONES: Record<AttendeeTicketStatus, StatusTone> = {
    VALID: "positive",
    CHECKED_IN: "neutral",
    CANCELLATION_PENDING: "waiting",
    VOIDED: "negative",
};

/** One formatted source for the table and exported file, with fail-closed masked contacts. */
export function useAttendeeColumns() {
    const t = useAttendeesCopy();
    const f = useOrgFormatters();
    const locale = useLocale() === "en" ? "en" : "vi";
    const fields = [
        {
            id: "ticket",
            header: t.ticket,
            value: (row: OrgAttendeeDto) => formatDisplayCode("ticket", row.id),
        },
        {
            id: "order",
            header: t.order,
            value: (row: OrgAttendeeDto) => formatDisplayCode("order", row.order_id),
        },
        {
            id: "recipient",
            header: t.recipient,
            value: (row: OrgAttendeeDto) => row.customer_name ?? t.missing,
        },
        {
            id: "phone",
            header: t.phone,
            value: (row: OrgAttendeeDto) =>
                maskedAttendeeContact(row.customer_phone_masked),
        },
        {
            id: "email",
            header: t.email,
            value: (row: OrgAttendeeDto) =>
                row.customer_email_masked
                    ? maskedAttendeeContact(row.customer_email_masked)
                    : t.missing,
        },
        {
            id: "ticketClass",
            header: t.ticketClass,
            value: (row: OrgAttendeeDto) =>
                row.ticket_class_name?.[locale] ?? t.missing,
        },
        {
            id: "zone",
            header: t.zone,
            value: (row: OrgAttendeeDto) =>
                row.zone_name?.[locale] ?? t.missing,
        },
        {
            id: "seat",
            header: t.seat,
            value: (row: OrgAttendeeDto) => row.seat_label ?? t.unnumbered,
        },
        {
            id: "status",
            header: t.status,
            value: (row: OrgAttendeeDto) => t.states[row.status],
        },
        {
            id: "checkedInAt",
            header: t.checkedInAt,
            value: (row: OrgAttendeeDto) =>
                row.checked_in_at
                    ? f.formatTableDateTime(row.checked_in_at)
                    : row.status === "VOIDED" ||
                        row.status === "CANCELLATION_PENDING"
                      ? t.notApplicable
                      : t.notCheckedIn,
        },
    ];
    const columns: DataTableColumn<OrgAttendeeDto>[] = fields.map((field) => ({
        id: field.id,
        header: field.header,
        cell: (row) =>
            field.id === "status" ? (
                <StatusTag tone={STATUS_TONES[row.status]}>
                    {field.value(row)}
                </StatusTag>
            ) : (
                <span
                    className={
                        field.id === "ticket" || field.id === "order"
                            ? "break-words font-code-md text-code-md"
                            : field.id === "email"
                              ? "break-all"
                              : "break-words"
                    }
                >
                    {field.value(row)}
                </span>
            ),
    }));
    return {
        columns,
        headers: fields.map((field) => field.header),
        formatRow: (row: OrgAttendeeDto) =>
            fields.map((field) => field.value(row)),
    };
}

/** Object records become labelled rows on phones; no contact reveal action is offered. */
export function AttendeesTable({
    tickets,
    page,
    total,
    setPage,
    disabled,
}: {
    tickets: OrgAttendeeDto[];
    page: number;
    total: number;
    setPage: (page: number) => void;
    disabled: boolean;
}) {
    const t = useAttendeesCopy();
    const { columns } = useAttendeeColumns();
    return (
        <DataTable
            caption={t.table}
            columns={columns}
            rows={tickets}
            getRowKey={(row) => row.id}
            stickyTopClassName={ORG_BELOW_EVENT_TABS_TOP_CLASS}
            phoneLayout={{
                type: "stack",
                fieldLayout: "rows",
                title: (row) => (
                    <span className="break-words font-code-md text-code-md">
                        {formatDisplayCode("ticket", row.id)}
                    </span>
                ),
                status: (row) => (
                    <StatusTag tone={STATUS_TONES[row.status]}>
                        {t.states[row.status]}
                    </StatusTag>
                ),
                figureColumnIds: [
                    "order",
                    "recipient",
                    "phone",
                    "email",
                    "ticketClass",
                    "zone",
                    "seat",
                    "checkedInAt",
                ],
            }}
            footer={
                <TablePagination
                    page={page}
                    total={total}
                    itemLabel={t.tickets}
                    onPageChange={setPage}
                    isDisabled={disabled}
                />
            }
        />
    );
}
