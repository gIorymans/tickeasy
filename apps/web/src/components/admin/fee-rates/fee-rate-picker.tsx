"use client";

import { useId, useState, type ReactNode } from "react";
import { ADMIN_CONTROL_HEIGHT_CLASS } from "@/components/admin/ui/admin-button-variants";
import { cn } from "@/lib/cn";

const RESULT_LIMIT = 6;

interface FeeRatePickerProps<Item> {
  label: string;
  placeholder: string;
  emptyMessage: string;
  items: readonly Item[];
  getKey: (item: Item) => string;
  matches: (item: Item, term: string) => boolean;
  /** One result: its name and either an add button or why it cannot get an own rate. */
  renderItem: (item: Item) => ReactNode;
}

/** Search box with a short result list, used to add an organization or event to its zone. */
export function FeeRatePicker<Item>({ label, placeholder, emptyMessage, items, getKey, matches, renderItem }: FeeRatePickerProps<Item>) {
  const inputId = useId();
  const [term, setTerm] = useState("");
  const results = term.trim() ? items.filter((item) => matches(item, term)).slice(0, RESULT_LIMIT) : [];
  return (
    <div className="flex flex-col gap-admin-xs">
      <label htmlFor={inputId} className="text-admin-label-md text-admin-ink-muted">
        {label}
      </label>
      <input
        id={inputId}
        type="search"
        value={term}
        onChange={(event) => setTerm(event.target.value)}
        placeholder={placeholder}
        className={cn(
          "w-full rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info md:max-w-[28rem] max-md:text-[16px]",
          ADMIN_CONTROL_HEIGHT_CLASS,
        )}
      />
      {term.trim() &&
        (results.length === 0 ? (
          <p className="text-admin-body-sm text-admin-ink-muted">{emptyMessage}</p>
        ) : (
          <ul className="divide-y divide-admin-border rounded-admin-sm border border-admin-border md:max-w-[42rem]">
            {results.map((item) => (
              <li key={getKey(item)} className="flex flex-wrap items-center justify-between gap-admin-sm px-admin-md py-admin-sm">
                {renderItem(item)}
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}
