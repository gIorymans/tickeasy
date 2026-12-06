"use client";

import type { ReactNode } from "react";
import { TicketNumberField } from "../event-creator/ticketing-fields";
import { useEditCopy } from "./edit-copy";
import { useEditorReadOnly } from "../event-creator/read-only-context";

/** Inline flag is attached to the label rather than deferred until submission. */
export function ReviewFlag() { const t = useEditCopy(); if (useEditorReadOnly()) return null; return <span className="rounded-sm bg-info-surface p-xs text-label-sm text-info">{t.flag}</span>; }

/** Shared semantic field shell for review-aware numeric and time controls. */
export function EditField({ id, label, review = false, hint, error, children }: { id: string; label: string; review?: boolean; hint?: string; error?: string; children: ReactNode }) {
  return <div className="flex min-w-0 flex-col gap-sm"><label id={`${id}-label`} htmlFor={id} className="flex flex-wrap items-center gap-sm text-label-md">{label}{review && <ReviewFlag />}</label>{children}{hint && <p id={`${id}-hint`} className="text-body-sm text-ink-subtle">{hint}</p>}{error && <p id={`${id}-error`} className="text-body-sm text-danger">{error}</p>}</div>;
}

/** Nullable integer input; monetary display uses native locale grouping on blur. */
export function EditNumber({ id, label, value, onChange, review, hint, error, money = false }: { id: string; label: string; value: number | null; onChange: (value: number | null) => void; review?: boolean; hint?: string; error?: string; money?: boolean }) {
  return <TicketNumberField id={id} label={<span className="inline-flex flex-wrap items-center gap-sm">{label}{review && <ReviewFlag />}</span>} value={value} onChange={onChange} money={money} hint={hint} error={error} />;
}
