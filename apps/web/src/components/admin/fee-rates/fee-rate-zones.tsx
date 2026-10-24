"use client";

import { Plus, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type ReactNode } from "react";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { useAdminFormatters } from "@/hooks/use-admin-formatters";
import { matchesSearchTerm } from "@/lib/admin/search-match";
import { cn } from "@/lib/cn";
import type { FeeRateOverviewDto, FeeRateScope } from "@/types/admin";
import { FeeRateInput } from "./fee-rate-input";
import { FeeRatePicker } from "./fee-rate-picker";
import { feeRatePanelId, feeRateTabId } from "./fee-rate-tabs";
import { Cell, Effective, RateValue, ROW_GRID, RowButtons, RowHeader, RowShell, RowTags, SMALL_BUTTON } from "./fee-rate-row";
import type { FeeRateDraft } from "./use-fee-rate-draft";
import { parseFeeRatePercent, validateFeeRate } from "@/lib/admin/fee-rate";

interface ZoneProps {
  data: FeeRateOverviewDto;
  draft: FeeRateDraft;
  disabled: boolean;
}

/** Valid basis points typed in a field, or the saved value while it is empty or wrong. */
function shownBp(text: string, fallback: number | null): number | null {
  const value = parseFeeRatePercent(text);
  return value !== null && !validateFeeRate(value) ? value : fallback;
}

/** Panel of one level's tab: what the level does, an optional header action, then its rows. */
function Zone({ level, description, action, children }: { level: FeeRateScope; description: string; action?: ReactNode; children: ReactNode }) {
  return (
    <div role="tabpanel" id={feeRatePanelId(level)} aria-labelledby={feeRateTabId(level)}>
      <div className="flex flex-wrap items-start justify-between gap-admin-md p-admin-lg">
        <p className="min-w-0 flex-1 basis-64 text-admin-body-md text-admin-ink-muted">{description}</p>
        {action}
      </div>
      {children}
    </div>
  );
}

/** "Thêm …" button in a zone header that opens a search to pick what gets an own rate. */
function AddPanel({ label, isOpen, onToggle, children }: { label: string; isOpen: boolean; onToggle: () => void; children: ReactNode }) {
  const t = useTranslations("AdminFeeRates.add");
  return (
    <>
      <button type="button" onClick={onToggle} aria-expanded={isOpen} className={adminButtonVariants({ variant: isOpen ? "secondary" : "primary" })}>
        {isOpen ? <X aria-hidden className="size-4" /> : <Plus aria-hidden className="size-4" />}
        {isOpen ? t("close") : label}
      </button>
      {isOpen && <div className="order-last w-full">{children}</div>}
    </>
  );
}

function EmptyRows({ message }: { message: string }) {
  return <p className="border-t border-admin-border px-admin-lg py-admin-lg text-admin-body-md text-admin-ink-muted">{message}</p>;
}

export function EventsZone({ data, draft, disabled }: ZoneProps) {
  const t = useTranslations("AdminFeeRates");
  const { formatFeeRate, formatDateTime } = useAdminFormatters();
  const idPrefix = useId();
  const [adding, setAdding] = useState(false);
  const eventOf = (id: string) => data.events.find((event) => event.id === id);

  return (
    <Zone
      level="EVENT"
      description={t("events.description")}
      action={
        <AddPanel label={t("add.event")} isOpen={adding} onToggle={() => setAdding((value) => !value)}>
          <FeeRatePicker
            label={t("events.searchLabel")}
            placeholder={t("events.searchPlaceholder")}
            emptyMessage={t("events.searchEmpty")}
            items={data.events}
            getKey={(event) => event.id}
            matches={(event, term) => matchesSearchTerm(event.name, term) || matchesSearchTerm(event.organization_name, term)}
            renderItem={(event) => {
              const current = draft.resolveSaved(event);
              return (
                <>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="break-words text-admin-body-md text-admin-ink">{event.name}</span>
                    <span className="text-admin-body-sm text-admin-ink-muted">
                      {event.organization_name}
                      {!event.locked && ` · ${t("add.current", { rate: formatFeeRate(current.rate_bp), source: t(`add.sources.${current.source}`) })}`}
                    </span>
                  </span>
                  {event.locked ? (
                    <span className="text-admin-body-sm text-admin-ink-muted">
                      {t("events.locked", {
                        rate: formatFeeRate(event.locked.rate_bp),
                        date: formatDateTime(event.locked.locked_at),
                        source: t(`events.lockedSource.${event.locked.source}`),
                      })}
                    </span>
                  ) : draft.eventRows.some((item) => item.id === event.id) ? (
                    <span className="text-admin-body-sm text-admin-ink-muted">{t("events.hasOwn")}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        draft.addEvent(event.id);
                        setAdding(false);
                      }}
                      disabled={disabled}
                      aria-label={t("events.addLabel", { name: event.name })}
                      className={cn(adminButtonVariants({ variant: "secondary" }), SMALL_BUTTON)}
                    >
                      {t("events.add")}
                    </button>
                  )}
                </>
              );
            }}
          />
        </AddPanel>
      }
    >
      {draft.eventRows.length === 0 ? (
        <EmptyRows message={t("events.empty")} />
      ) : (
        <div className="border-t border-admin-border">
          <RowHeader grid={ROW_GRID.event} labels={[t("columns.event"), t("columns.rate"), t("columns.effective"), t("columns.actions")]} />
          <ul aria-label={t("events.caption")}>
            {draft.eventRows.map((item) => {
              const event = eventOf(item.id);
              const name = event?.name ?? item.id;
              const key = `event:${item.id}`;
              const removed = item.edit === "remove";
              const changed = draft.isEventChanged(item);
              const open = !removed && draft.isRowOpen(key);
              const text = draft.eventRate(item);
              return (
                <RowShell key={item.id} grid={ROW_GRID.event} open={open} removed={removed}>
                  <div className="col-span-2 flex min-w-0 flex-col gap-admin-xs md:col-span-1">
                    <span className={cn("break-words text-admin-body-md font-medium text-admin-ink", removed && "text-admin-ink-muted line-through")}>{name}</span>
                    <span className="text-admin-body-sm text-admin-ink-muted">{event?.organization_name}</span>
                    <span className="flex flex-wrap gap-admin-xs">
                      <RowTags isNew={!item.saved} changed={changed && !removed} />
                    </span>
                  </div>
                  <Cell label={t("columns.rate")}>
                    {removed ? (
                      <span className="text-admin-body-sm text-admin-warning">{t("rowActions.willRemoveEvent")}</span>
                    ) : open ? (
                      <FeeRateInput
                        id={`${idPrefix}-${item.id}`}
                        ariaLabel={`${t("events.rate")} ${name}`}
                        value={text}
                        error={draft.errors[key]}
                        disabled={disabled}
                        onChange={(value) => draft.editEvent(item.id, value)}
                      />
                    ) : (
                      <RateValue savedBp={item.saved?.rate_bp ?? null} currentBp={shownBp(text, item.saved?.rate_bp ?? null)} platformBp={draft.platformBp} />
                    )}
                  </Cell>
                  <Cell label={t("columns.effective")}>
                    <Effective setting={item.saved} changed={changed} />
                  </Cell>
                  <RowButtons
                    name={name}
                    open={open}
                    changed={changed}
                    removed={removed}
                    disabled={disabled}
                    onEdit={() => draft.openRow(key)}
                    onDone={() => draft.closeRow(key)}
                    onUndo={() => draft.undoEvent(item.id)}
                    onRemove={() => draft.removeEvent(item)}
                  />
                </RowShell>
              );
            })}
          </ul>
        </div>
      )}
    </Zone>
  );
}

export function OrganizationsZone({ data, draft, disabled }: ZoneProps) {
  const t = useTranslations("AdminFeeRates");
  const { formatFeeRate } = useAdminFormatters();
  const idPrefix = useId();
  const [adding, setAdding] = useState(false);
  const organizationOf = (id: string) => data.organizations.find((org) => org.id === id);

  return (
    <Zone
      level="ORGANIZATION"
      description={t("organizations.description")}
      action={
        <AddPanel label={t("add.organization")} isOpen={adding} onToggle={() => setAdding((value) => !value)}>
          <FeeRatePicker
            label={t("organizations.searchLabel")}
            placeholder={t("organizations.searchPlaceholder")}
            emptyMessage={t("organizations.searchEmpty")}
            items={data.organizations}
            getKey={(org) => org.id}
            matches={(org, term) => matchesSearchTerm(org.legal_name, term) || matchesSearchTerm(org.display_name, term)}
            renderItem={(org) => {
              const own = org.override !== null;
              return (
                <>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="break-words text-admin-body-md text-admin-ink">{org.display_name}</span>
                    <span className="break-words text-admin-body-sm text-admin-ink-muted">
                      {org.legal_name} ·{" "}
                      {t("add.current", {
                        rate: formatFeeRate(org.override?.rate_bp ?? data.platform.rate_bp),
                        source: t(`add.sources.${own ? "ORGANIZATION" : "PLATFORM"}`),
                      })}
                    </span>
                  </span>
                  {draft.organizationRows.some((item) => item.id === org.id) ? (
                    <span className="text-admin-body-sm text-admin-ink-muted">{t("organizations.hasOwn")}</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        draft.addOrganization(org.id);
                        setAdding(false);
                      }}
                      disabled={disabled}
                      aria-label={t("organizations.addLabel", { name: org.display_name })}
                      className={cn(adminButtonVariants({ variant: "secondary" }), SMALL_BUTTON)}
                    >
                      {t("organizations.add")}
                    </button>
                  )}
                </>
              );
            }}
          />
        </AddPanel>
      }
    >
      {draft.organizationRows.length === 0 ? (
        <EmptyRows message={t("organizations.empty")} />
      ) : (
        <div className="border-t border-admin-border">
          <RowHeader
            grid={ROW_GRID.organization}
            labels={[t("columns.organization"), t("columns.rate"), t("columns.note"), t("columns.effective"), t("columns.actions")]}
          />
          <ul aria-label={t("organizations.caption")}>
            {draft.organizationRows.map((item) => {
              const organization = organizationOf(item.id);
              const name = organization?.display_name ?? item.id;
              const key = `org:${item.id}`;
              const removed = item.edit === "remove";
              const changed = draft.isOrganizationChanged(item);
              const open = !removed && draft.isRowOpen(key);
              const text = draft.organizationRate(item);
              const note = draft.organizationNote(item);
              const noteId = `${idPrefix}-${item.id}-note`;
              const noteError = draft.errors[`org-note:${item.id}`];
              return (
                <RowShell key={item.id} grid={ROW_GRID.organization} open={open} removed={removed}>
                  <div className="col-span-2 flex min-w-0 flex-col gap-admin-xs md:col-span-1">
                    <span className={cn("break-words text-admin-body-md font-medium text-admin-ink", removed && "text-admin-ink-muted line-through")}>{name}</span>
                    {organization && organization.legal_name !== name && (
                      <span className="break-words text-admin-body-sm text-admin-ink-muted">{organization.legal_name}</span>
                    )}
                    <span className="flex flex-wrap gap-admin-xs">
                      <RowTags isNew={!item.saved} changed={changed && !removed} />
                    </span>
                  </div>
                  <Cell label={t("columns.rate")}>
                    {removed ? (
                      <span className="text-admin-body-sm text-admin-warning">{t("rowActions.willRemove")}</span>
                    ) : open ? (
                      <FeeRateInput
                        id={`${idPrefix}-${item.id}`}
                        ariaLabel={`${t("organizations.rate")} ${name}`}
                        value={text}
                        error={draft.errors[key]}
                        disabled={disabled}
                        onChange={(value) => draft.editOrganization(item, { rate: value })}
                      />
                    ) : (
                      <RateValue savedBp={item.saved?.rate_bp ?? null} currentBp={shownBp(text, item.saved?.rate_bp ?? null)} platformBp={draft.platformBp} />
                    )}
                  </Cell>
                  <Cell label={t("columns.note")} className="col-span-2 max-md:order-1 md:col-span-1">
                    {open ? (
                      <>
                        <textarea
                          id={noteId}
                          rows={2}
                          value={note}
                          disabled={disabled}
                          placeholder={t("organizations.notePlaceholder")}
                          aria-label={`${t("organizations.note")} ${name}`}
                          aria-invalid={noteError ? true : undefined}
                          aria-describedby={noteError ? `${noteId}-error` : undefined}
                          onChange={(event) => draft.editOrganization(item, { note: event.target.value })}
                          className={cn(
                            "w-full rounded-admin-sm border bg-admin-surface p-admin-sm text-admin-body-md text-admin-ink focus:outline-2 focus:-outline-offset-1 focus:outline-admin-info max-md:text-[16px]",
                            noteError ? "border-admin-danger" : "border-admin-border-strong",
                          )}
                        />
                        {noteError && (
                          <p id={`${noteId}-error`} className="text-admin-body-sm text-admin-danger">
                            {t(`errors.${noteError}`)}
                          </p>
                        )}
                      </>
                    ) : (
                      <span className={cn("whitespace-pre-line break-words text-admin-body-md", removed ? "text-admin-ink-muted" : "text-admin-ink")}>{note || "-"}</span>
                    )}
                  </Cell>
                  <Cell label={t("columns.effective")}>
                    <Effective setting={item.saved} changed={changed} />
                  </Cell>
                  <RowButtons
                    name={name}
                    open={open}
                    changed={changed}
                    removed={removed}
                    disabled={disabled}
                    onEdit={() => draft.openRow(key)}
                    onDone={() => draft.closeRow(key)}
                    onUndo={() => draft.undoOrganization(item.id)}
                    onRemove={() => draft.removeOrganization(item)}
                  />
                </RowShell>
              );
            })}
          </ul>
        </div>
      )}
    </Zone>
  );
}

export function PlatformZone({ data, draft, disabled }: ZoneProps) {
  const t = useTranslations("AdminFeeRates");
  const id = useId();
  const open = draft.isRowOpen("platform");
  const changed = draft.platformChanged;
  return (
    <Zone level="PLATFORM" description={t("platform.description")}>
      <div className="border-t border-admin-border">
        <RowHeader grid={ROW_GRID.platform} labels={[t("columns.scope"), t("platform.label"), t("columns.effective"), t("columns.actions")]} />
        <ul aria-label={t("platform.label")}>
          <RowShell grid={ROW_GRID.platform} open={open} removed={false}>
            <div className="col-span-2 flex min-w-0 flex-col gap-admin-xs md:col-span-1">
              <span className="text-admin-body-md font-medium text-admin-ink">{t("history.platformTarget")}</span>
              <span className="flex flex-wrap gap-admin-xs">
                <RowTags isNew={false} changed={changed} />
              </span>
            </div>
            <Cell label={t("platform.label")}>
              {open ? (
                <FeeRateInput id={id} ariaLabel={t("platform.label")} value={draft.platformText} error={draft.errors.platform} disabled={disabled} onChange={draft.setPlatform} />
              ) : (
                <RateValue savedBp={data.platform.rate_bp} currentBp={draft.platformBp} platformBp={draft.platformBp} compare={false} />
              )}
            </Cell>
            <Cell label={t("columns.effective")}>
              <Effective setting={data.platform} changed={changed} />
            </Cell>
            <RowButtons
              name={t("platform.label")}
              open={open}
              changed={changed}
              removed={false}
              removable={false}
              disabled={disabled}
              onEdit={() => draft.openRow("platform")}
              onDone={() => draft.closeRow("platform")}
              onUndo={draft.undoPlatform}
            />
          </RowShell>
        </ul>
      </div>
    </Zone>
  );
}
