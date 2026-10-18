"use client";

import { useMemo, useState } from "react";

export type SortDirection = "ascending" | "descending";

export interface TableSort {
  columnId: string;
  direction: SortDirection;
}

/**
 * Client-side sorting for a data table. Only columns with a comparator can be sorted.
 * Pressing the current column flips the direction; another column starts ascending.
 * @param rows rows in their original order
 * @param comparators ascending comparator per sortable column id
 * @param initialSort sort applied on first render, or null for the original order
 */
export function useTableSort<Row>(
  rows: readonly Row[],
  comparators: Record<string, (a: Row, b: Row) => number>,
  initialSort: TableSort | null = null,
) {
  const [sort, setSort] = useState<TableSort | null>(initialSort);

  const sortedRows = useMemo(() => {
    const compare = sort ? comparators[sort.columnId] : undefined;
    if (!sort || !compare) return [...rows];
    const factor = sort.direction === "ascending" ? 1 : -1;
    return [...rows].sort((a, b) => compare(a, b) * factor);
  }, [comparators, rows, sort]);

  const toggleSort = (columnId: string) => {
    setSort((current) =>
      current?.columnId === columnId
        ? { columnId, direction: current.direction === "ascending" ? "descending" : "ascending" }
        : { columnId, direction: "ascending" },
    );
  };

  return { sortedRows, sort, toggleSort };
}
