/** Quotes a CSV cell when it holds a separator, quote or line break (RFC 4180). */
function csvCell(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * Downloads rows as a UTF-8 CSV file (with BOM so spreadsheet apps read Vietnamese correctly).
 * @param fileName e.g. `ho-so-ban-to-chuc.csv`
 * @param header column titles
 * @param rows cell values, already formatted
 */
export function downloadCsv(fileName: string, header: string[], rows: string[][]): void {
  const content = [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  const blob = new Blob([`﻿${content}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(url);
}
