"use client";

import { Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useRef, type FormEvent } from "react";

interface TicketSearchFieldProps {
  value: string;
  onChange: (value: string) => void;
}

/**
 * Narrows "Vé của tôi" by ticket code or event name as the buyer types; the list is already on the
 * device, so there is nothing to submit. Enter only closes the phone keyboard.
 */
export function TicketSearchField({ value, onChange }: TicketSearchFieldProps) {
  const t = useTranslations("MyTickets.search");
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    inputRef.current?.blur();
  };

  const clear = () => {
    onChange("");
    inputRef.current?.focus();
  };

  return (
    <form role="search" onSubmit={handleSubmit} className="flex w-full flex-col gap-xs md:max-w-[480px]">
      <label htmlFor={inputId} className="text-label-md text-ink-muted">
        {t("label")}
      </label>
      <div className="relative">
        <Search
          aria-hidden
          size={20}
          strokeWidth={1.75}
          className="pointer-events-none absolute top-1/2 left-md -translate-y-1/2 text-ink-subtle"
        />
        <input
          ref={inputRef}
          id={inputId}
          type="search"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={t("placeholder")}
          enterKeyHint="search"
          autoComplete="off"
          className="h-3xl w-full rounded-sm border border-border-strong bg-surface pr-3xl pl-[40px] text-body-md text-ink placeholder:text-ink-subtle focus:border-info focus:ring-1 focus:ring-info focus:outline-none focus-visible:outline-none [&::-webkit-search-cancel-button]:hidden"
        />
        {value && (
          <button
            type="button"
            onClick={clear}
            aria-label={t("clear")}
            className="absolute top-1/2 right-xs inline-flex size-tap-min -translate-y-1/2 items-center justify-center rounded-sm text-ink-subtle hover:text-ink"
          >
            <X aria-hidden size={20} strokeWidth={1.75} />
          </button>
        )}
      </div>
    </form>
  );
}
