"use client";

import { cn } from "@/lib/cn";
import { CREATOR_INPUT } from "./creator-fields";

/** Tomorrow at 12:00 in the venue zone, in datetime-local format. */
function tomorrowNoonInVenue() {
  const date = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(Date.now() + 24 * 60 * 60_000));
  return `${date}T12:00`;
}

/**
 * Native datetime input in 15-minute steps. An empty picker seeds itself with the current time, so its
 * minute column would list the current minute next to 00/15/30/45; opening an empty field with the pointer
 * therefore starts from tomorrow at 12:00. `value` and `onChange` use the datetime-local format.
 */
export function QuarterHourDateTime({ id, value, onChange, required, invalid, describedBy, className }: {
  id: string; value: string; onChange: (value: string) => void; required?: boolean; invalid?: boolean; describedBy?: string; className?: string;
}) {
  return <input
    id={id}
    type="datetime-local"
    step={900}
    required={required}
    value={value}
    onPointerDown={(event) => {
      if (value) return;
      // Filling the value re-renders the input and Chrome drops the picker it was opening, so open it
      // ourselves once the default is in place; the click's user activation is still valid then.
      event.preventDefault();
      const input = event.currentTarget;
      onChange(tomorrowNoonInVenue());
      requestAnimationFrame(() => { input.focus(); try { input.showPicker(); } catch { /* already open or unsupported */ } });
    }}
    onChange={(event) => onChange(event.target.value)}
    aria-invalid={invalid || undefined}
    aria-describedby={describedBy}
    className={cn(CREATOR_INPUT, "min-w-0 w-full tabular-nums", invalid && "border-danger", className)}
  />;
}
