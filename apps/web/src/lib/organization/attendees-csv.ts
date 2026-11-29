import type { OrgAttendeeDto } from "@/types/org-attendees";

/** Fail closed if a future adapter accidentally supplies an unmasked contact field. */
export function maskedAttendeeContact(value: string | null): string {
    return value && /[*•]/u.test(value) ? value : "••••";
}

function csvCell(value: string): string {
    // Spreadsheet formulas remain plain text, including when preceded by whitespace.
    const safe = /^[\s\u0000-\u001f]*[=+@-]/u.test(value) ? `'${value}` : value;
    return `"${safe.replace(/"/g, '""')}"`;
}

/** UTF-8 BOM and RFC 4180 escaping preserve Vietnamese and literal cell contents. */
export function attendeeCsvContent(
    headers: readonly string[],
    rows: readonly (readonly string[])[],
): string {
    return `\uFEFF${[headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
}

/** Download a filtered masked list; formatting is supplied by the current workspace locale. */
export function downloadAttendeeCsv(
    fileName: string,
    headers: readonly string[],
    tickets: readonly OrgAttendeeDto[],
    formatRow: (ticket: OrgAttendeeDto) => string[],
): void {
    const blob = new Blob(
        [attendeeCsvContent(headers, tickets.map(formatRow))],
        { type: "text/csv;charset=utf-8" },
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1_000);
}

export function downloadFileFromUrl(fileName: string, url: string): void {
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.target = "_blank";
    link.rel = "noopener";
    document.body.append(link);
    link.click();
    link.remove();
}
