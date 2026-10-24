"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminStatusTag } from "@/components/admin/ui/admin-status-tag";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { matchesSearchTerm } from "@/lib/admin/search-match";
import { cn } from "@/lib/cn";
import type { FeeRateEventDto, FeeRateOverviewDto, FeeRateScope } from "@/types/admin";
import { FeeRatePicker } from "./fee-rate-picker";
import { SMALL_BUTTON } from "./fee-rate-row";
import type { FeeRateDraft } from "./use-fee-rate-draft";

/**
 * Answers "which rate will this event get?": the frozen rate once approved, otherwise each level
 * in priority order with the one that wins, and what changes once the pending edits are saved.
 */
export function FeeRateLookup({ data, draft }: { data: FeeRateOverviewDto; draft: FeeRateDraft }) {
  const t = useTranslations("AdminFeeRates.lookup");
  const [eventId, setEventId] = useState<string | null>(null);
  const event = eventId ? data.events.find((item) => item.id === eventId) : undefined;

  return (
    <section aria-labelledby="fee-lookup-title" className="flex flex-col gap-admin-md rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
      <h2 id="fee-lookup-title" className="text-admin-title-sm text-admin-ink">
        {t("title")}
      </h2>
      {event ? (
        <LookupResult event={event} data={data} draft={draft} onClear={() => setEventId(null)} />
      ) : (
        <FeeRatePicker
          label={t("label")}
          placeholder={t("placeholder")}
          emptyMessage={t("empty")}
          items={data.events}
          getKey={(item) => item.id}
          matches={(item, term) => matchesSearchTerm(item.name, term) || matchesSearchTerm(item.organization_name, term)}
          renderItem={(item) => (
            <button type="button" onClick={() => setEventId(item.id)} className="group flex min-w-0 flex-1 flex-col rounded-admin-sm text-left focus-visible:outline-2 focus-visible:outline-admin-info">
              <span className="break-words text-admin-body-md text-admin-info group-hover:underline">{item.name}</span>
              <span className="text-admin-body-sm text-admin-ink-muted">{item.organization_name}</span>
            </button>
          )}
        />
      )}
    </section>
  );
}

function LookupResult({ event, data, draft, onClear }: { event: FeeRateEventDto; data: FeeRateOverviewDto; draft: FeeRateDraft; onClear: () => void }) {
  const t = useTranslations("AdminFeeRates.lookup");
  const { formatFeeRate, formatDateTime } = useAdminFormatters();
  const organization = data.organizations.find((org) => org.id === event.organization_id);
  const now = draft.resolveSaved(event);
  const after = draft.resolveDraft(event);
  const levels: { scope: FeeRateScope; name: string; bp: number | undefined }[] = [
    { scope: "EVENT", name: t("levelEvent"), bp: event.override?.rate_bp },
    { scope: "ORGANIZATION", name: t("levelOrganization", { name: event.organization_name }), bp: organization?.override?.rate_bp },
    { scope: "PLATFORM", name: t("levelPlatform"), bp: data.platform.rate_bp },
  ];

  return (
    <div className="flex flex-col gap-admin-md">
      <div className="flex flex-wrap items-start justify-between gap-admin-sm">
        <div className="flex min-w-0 flex-col">
          <span className="break-words text-admin-body-md font-medium text-admin-ink">{event.name}</span>
          <span className="text-admin-body-sm text-admin-ink-muted">{event.organization_name}</span>
        </div>
        <button type="button" onClick={onClear} className={cn(adminButtonVariants({ variant: "ghost" }), SMALL_BUTTON)}>
          {t("clear")}
        </button>
      </div>

      {event.locked ? (
        <p className="rounded-admin-sm bg-admin-surface-sunken px-admin-md py-admin-sm text-admin-body-md text-admin-ink">
          {t("locked", { rate: formatFeeRate(event.locked.rate_bp), date: formatDateTime(event.locked.locked_at) })}
        </p>
      ) : (
        <>
          <ol className="divide-y divide-admin-border rounded-admin-sm border border-admin-border">
            {levels.map((level) => {
              const applied = level.scope === now.source;
              return (
                <li key={level.scope} className={cn("flex flex-wrap items-center justify-between gap-admin-sm px-admin-md py-admin-sm", applied && "bg-admin-row-selected")}>
                  <span className="text-admin-body-md text-admin-ink">{level.name}</span>
                  <span className="flex items-center gap-admin-sm">
                    <span className={cn("text-admin-number-md", level.bp === undefined ? "text-admin-ink-muted" : "text-admin-ink")}>
                      {level.bp === undefined ? t("none") : formatFeeRate(level.bp)}
                    </span>
                    {level.bp !== undefined && <AdminStatusTag tone={applied ? "info" : "neutral"} label={applied ? t("applied") : t("skipped")} />}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="text-admin-title-sm text-admin-ink">{t("wouldApply", { rate: formatFeeRate(now.rate_bp) })}</p>
          {(after.rate_bp !== now.rate_bp || after.source !== now.source) && (
            <p className="text-admin-body-md font-semibold text-admin-warning">{t("afterSave", { rate: formatFeeRate(after.rate_bp) })}</p>
          )}
        </>
      )}
    </div>
  );
}
