"use client";

import { useId, useRef, type FormEvent } from "react";
import { useFocusShortcut } from "@/hooks/use-focus-shortcut";
import { cn } from "@/lib/cn";
import { ADMIN_CONTROL_HEIGHT_CLASS, adminButtonVariants } from "./admin-button-variants";

interface AdminListSearchProps {
  label: string;
  placeholder: string;
  submitLabel: string;
  clearLabel: string;
  /** Keyword currently applied (from the URL). */
  value: string;
  onSearch: (keyword: string) => void;
  onClear: () => void;
}

/**
 * Keyword search above an admin list: submitted with Enter or the button, `/` focuses it, and a
 * clear button shows while a keyword is applied.
 */
export function AdminListSearch({ label, placeholder, submitLabel, clearLabel, value, onSearch, onClear }: AdminListSearchProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  useFocusShortcut(inputRef, "/");

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const keyword = new FormData(event.currentTarget).get("q");
    onSearch(typeof keyword === "string" ? keyword : "");
  };

  return (
    <form role="search" onSubmit={handleSubmit} className="flex flex-col gap-admin-xs">
      <label htmlFor={inputId} className="text-admin-label-md text-admin-ink-muted">
        {label}
      </label>
      <div className="flex flex-wrap gap-admin-sm">
        <input
          // Remount when the URL changes (back button, clear), so the box shows the active keyword.
          key={value}
          ref={inputRef}
          id={inputId}
          name="q"
          type="search"
          defaultValue={value}
          placeholder={placeholder}
          className={cn(
            "w-full min-w-0 rounded-admin-sm border border-admin-border-strong bg-admin-surface px-admin-md text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info md:w-[360px] max-md:text-[16px]",
            ADMIN_CONTROL_HEIGHT_CLASS,
          )}
        />
        <button type="submit" className={adminButtonVariants({ variant: "secondary" })}>
          {submitLabel}
        </button>
        {value && (
          <button type="button" onClick={onClear} className={adminButtonVariants({ variant: "ghost" })}>
            {clearLabel}
          </button>
        )}
      </div>
    </form>
  );
}
