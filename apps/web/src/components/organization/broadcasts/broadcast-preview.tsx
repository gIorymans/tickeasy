"use client";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import type { BroadcastValues } from "@/types/org-broadcast";
import { useBroadcastCopy } from "./broadcast-copy";

/** Plain text is rendered safely in both channels, preserving line breaks without raw HTML. */
export function BroadcastPreview({ values, count, scope, eventName }: { values: BroadcastValues; count: number; scope: string; eventName: string }) {
  const t = useBroadcastCopy();
  const f = useOrgFormatters();
  return <aside className="flex min-w-0 flex-col gap-xl bg-surface p-lg md:p-xl" aria-labelledby="broadcast-preview-title">
    <div className="flex flex-col gap-sm">
      <h3 id="broadcast-preview-title" className="text-headline-sm">{values.channel === "EMAIL" ? t.emailPreview : t.smsPreview}</h3>
      <p className="text-body-sm text-ink-subtle">{t.previewHint}</p>
    </div>
    <div className="flex min-w-0 flex-col gap-lg rounded-md border border-border p-lg">
      <p className="break-words text-body-sm text-ink-muted">{eventName}</p>
      {values.channel === "EMAIL" && <h4 className="break-words text-label-lg">{values.title.trim() || t.subjectPlaceholder}</h4>}
      <p className="whitespace-pre-wrap break-words text-body-sm">{values.content.trim() ? values.content : t.contentPlaceholder}</p>
    </div>
    <div className="flex flex-col gap-sm border-t border-border pt-lg" aria-live="polite" aria-atomic="true">
      <h3 className="text-label-md">{t.recipients}</h3>
      <p className="text-figure-md tabular-nums">{f.formatCount(count)} <span className="text-body-sm">{t.holders}</span></p>
      <p className="text-body-sm text-ink-muted">{scope}</p>
      <p className="text-body-sm text-ink-subtle">{t.estimated}</p>
      {!count && <p className="text-body-sm text-ink-muted">{t.noRecipients}</p>}
    </div>
  </aside>;
}
