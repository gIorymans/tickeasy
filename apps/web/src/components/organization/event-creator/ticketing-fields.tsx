"use client";

import { useState } from "react";
import { useLocale } from "next-intl";
import { sessionLocalValue, sessionUtcValue } from "@/lib/organization/event-sessions";
import { cn } from "@/lib/cn";
import { CREATOR_INPUT } from "./creator-fields";
import { QuarterHourDateTime } from "./quarter-hour-date-time";

/** Reusable labelled field with an adjacent validation message. */
export function TicketField({ id, label, error, children, hint }: { id: string; label: React.ReactNode; error?: string; hint?: string; children: React.ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-sm"><label htmlFor={id} className="text-label-md">{label}</label>{children}{hint && <p id={`${id}-hint`} className="text-body-sm text-ink-subtle">{hint}</p>}{error && <p id={`${id}-error`} className="text-body-sm text-danger">{error}</p>}</div>;
}

/** Integer input preserves incomplete numeric entries; money formats on blur without rounding. */
export function TicketNumberField({ id, label, value, onChange, money = false, decimal = false, error: issue, hint }: { id: string; label: React.ReactNode; value: number | null; onChange: (value: number | null) => void; money?: boolean; decimal?: boolean; error?: string; hint?: string }) {
  const locale = useLocale();
  // An empty field is listed under "Still missing"; inline errors are for values that are wrong.
  const error = value === null ? undefined : issue;
  const [focused, setFocused] = useState(false);
  const [raw, setRaw] = useState("");
  const formatted = value === null ? "" : money ? new Intl.NumberFormat(locale === "vi" ? "vi-VN" : "en-GB", { maximumFractionDigits: 20 }).format(value) : String(value);
  return <TicketField id={id} label={label} error={error} hint={hint}><div className="relative"><input id={id} type="text" inputMode={money || decimal ? "decimal" : "numeric"} value={focused ? raw : formatted}
    onFocus={() => { setRaw(value === null ? "" : String(value)); setFocused(true); }}
    onChange={(event) => { const text = event.target.value; if (!/^-?\d*(?:\.\d*)?$/.test(text)) return; setRaw(text); onChange(text === "" || text === "-" || text === "." ? null : Number(text)); }} onBlur={() => setFocused(false)} aria-invalid={!!error || undefined} aria-describedby={[error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ") || undefined} className={cn(CREATOR_INPUT, "tabular-nums", money && "pr-2xl", error && "border-danger")} />{money && <span aria-hidden className="pointer-events-none absolute inset-y-0 right-md flex items-center text-body-md text-ink-muted">₫</span>}</div></TicketField>;
}

/** Venue-time control in 15-minute slots; stores UTC and keeps date/time constraints next to the input. */
export function TicketDateField({ id, label, value, onChange, error: issue }: { id: string; label: string; value: string | null; onChange: (value: string | null) => void; error?: string }) {
  const error = value ? issue : undefined;
  return <TicketField id={id} label={label} error={error}><QuarterHourDateTime id={id} value={sessionLocalValue(value)} onChange={(local) => onChange(sessionUtcValue(local, true))} invalid={!!error} describedBy={error ? `${id}-error` : undefined} /></TicketField>;
}
