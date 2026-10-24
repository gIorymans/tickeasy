"use client";

import { useLocale } from "next-intl";
import { useState } from "react";
import { formatFeeRateInput, parseFeeRatePercent, validateFeeRate, type FeeRateFieldError } from "@/lib/admin/fee-rate";
import type { FeeRateChangesInput, FeeRateEventDto, FeeRateOverviewDto, FeeRateScope, FeeRateSettingDto } from "@/types/admin";

type OrganizationEdit = { rate: string; note: string } | "remove";
type EventEdit = { rate: string } | "remove";

/** Rate that would apply at approval and the level it comes from. */
export interface ResolvedFeeRate {
  rate_bp: number;
  source: FeeRateScope;
}

export interface DraftRow<Edit> {
  id: string;
  saved: FeeRateSettingDto | null;
  /** Undefined while the row is unchanged. */
  edit: Edit | undefined;
}

/**
 * Pending edits of the fee rate screen (TASK 18.2), kept apart from the saved rates: which rows
 * changed, their errors, and the payload that saves them all at once.
 */
export function useFeeRateDraft(saved: FeeRateOverviewDto | undefined) {
  const locale = useLocale();
  const [platform, setPlatform] = useState<string | undefined>(undefined);
  const [organizations, setOrganizations] = useState<Record<string, OrganizationEdit>>({});
  const [events, setEvents] = useState<Record<string, EventEdit>>({});
  /** Rows shown with their inputs (`org:{id}` or `event:{id}`); the rest are read-only. */
  const [openRows, setOpenRows] = useState<ReadonlySet<string>>(new Set());
  const setRowOpen = (key: string, open: boolean) =>
    setOpenRows((current) => {
      const next = new Set(current);
      if (open) next.add(key);
      else next.delete(key);
      return next;
    });

  const text = (setting: FeeRateSettingDto | null) => (setting ? formatFeeRateInput(setting.rate_bp, locale) : "");
  const platformText = platform ?? (saved ? text(saved.platform) : "");

  const changedPlatform = saved !== undefined && platform !== undefined && parseFeeRatePercent(platform) !== saved.platform.rate_bp;

  const organizationRows: DraftRow<OrganizationEdit>[] = saved
    ? [
        ...saved.organizations.filter((org) => org.override).map((org) => ({ id: org.id, saved: org.override, edit: organizations[org.id] })),
        ...Object.keys(organizations)
          .filter((id) => !saved.organizations.find((org) => org.id === id)?.override)
          .map((id) => ({ id, saved: null, edit: organizations[id] })),
      ]
    : [];

  const eventRows: DraftRow<EventEdit>[] = saved
    ? [
        ...saved.events.filter((event) => event.override && !event.locked).map((event) => ({ id: event.id, saved: event.override, edit: events[event.id] })),
        ...Object.keys(events)
          .filter((id) => !saved.events.find((event) => event.id === id)?.override)
          .map((id) => ({ id, saved: null, edit: events[id] })),
      ]
    : [];

  const isOrganizationChanged = (row: DraftRow<OrganizationEdit>) => {
    if (row.edit === undefined) return false;
    if (row.edit === "remove") return row.saved !== null;
    return !row.saved || parseFeeRatePercent(row.edit.rate) !== row.saved.rate_bp || row.edit.note.trim() !== (row.saved.note ?? "");
  };
  const isEventChanged = (row: DraftRow<EventEdit>) => {
    if (row.edit === undefined) return false;
    if (row.edit === "remove") return row.saved !== null;
    return !row.saved || parseFeeRatePercent(row.edit.rate) !== row.saved.rate_bp;
  };

  const changedOrganizations = organizationRows.filter(isOrganizationChanged);
  const changedEvents = eventRows.filter(isEventChanged);
  const changeCount = (changedPlatform ? 1 : 0) + changedOrganizations.length + changedEvents.length;

  /** Errors of the edited fields, keyed `platform`, `org:{id}`, `org-note:{id}` or `event:{id}`. */
  const errors: Record<string, FeeRateFieldError> = {};
  if (platform !== undefined) {
    const error = validateFeeRate(parseFeeRatePercent(platform));
    if (error) errors.platform = error;
  }
  organizationRows.forEach((row) => {
    if (!row.edit || row.edit === "remove") return;
    const error = validateFeeRate(parseFeeRatePercent(row.edit.rate));
    if (error) errors[`org:${row.id}`] = error;
    if (!row.edit.note.trim()) errors[`org-note:${row.id}`] = "noteRequired";
  });
  eventRows.forEach((row) => {
    if (!row.edit || row.edit === "remove") return;
    const error = validateFeeRate(parseFeeRatePercent(row.edit.rate));
    if (error) errors[`event:${row.id}`] = error;
  });

  const reset = () => {
    setPlatform(undefined);
    setOrganizations({});
    setEvents({});
    setOpenRows(new Set());
  };

  /** Valid basis points typed in a field, or null while it is empty or wrong. */
  const validBp = (input: string) => {
    const value = parseFeeRatePercent(input);
    return value !== null && !validateFeeRate(value) ? value : null;
  };
  const savedPlatformBp = saved?.platform.rate_bp ?? 0;
  const draftPlatformBp = platform !== undefined ? (validBp(platform) ?? savedPlatformBp) : savedPlatformBp;

  /** Own rate of a level after the pending edits; undefined when it has none. */
  const draftOwn = <Edit extends { rate: string } | "remove">(rows: DraftRow<Edit>[], id: string) => {
    const row = rows.find((item) => item.id === id);
    if (!row || row.edit === "remove") return undefined;
    if (row.edit) return validBp(row.edit.rate) ?? row.saved?.rate_bp;
    return row.saved?.rate_bp;
  };

  /** Rate an event gets at approval from what is saved, or from the pending edits. */
  const resolve = (event: FeeRateEventDto, withDraft: boolean): ResolvedFeeRate => {
    const organization = saved?.organizations.find((org) => org.id === event.organization_id);
    const eventBp = withDraft ? draftOwn(eventRows, event.id) : event.override?.rate_bp;
    if (eventBp !== undefined) return { rate_bp: eventBp, source: "EVENT" };
    const organizationBp = withDraft ? draftOwn(organizationRows, event.organization_id) : organization?.override?.rate_bp;
    if (organizationBp !== undefined) return { rate_bp: organizationBp, source: "ORGANIZATION" };
    return { rate_bp: withDraft ? draftPlatformBp : savedPlatformBp, source: "PLATFORM" };
  };

  return {
    platformText,
    platformChanged: changedPlatform,
    organizationRows,
    eventRows,
    changeCount,
    isDirty: changeCount > 0,
    /** Pending changes per level, for the tab badges. */
    changeCounts: { EVENT: changedEvents.length, ORGANIZATION: changedOrganizations.length, PLATFORM: changedPlatform ? 1 : 0 } satisfies Record<FeeRateScope, number>,
    /** First level holding a field to fix, so saving can switch to it; null when all are valid. */
    firstErrorLevel: ((): FeeRateScope | null => {
      const keys = Object.keys(errors);
      if (keys.some((key) => key.startsWith("event:"))) return "EVENT";
      if (keys.some((key) => key.startsWith("org"))) return "ORGANIZATION";
      return keys.includes("platform") ? "PLATFORM" : null;
    })(),
    errors,
    /** Text shown in a row's rate input. */
    organizationRate: (row: DraftRow<OrganizationEdit>) => (row.edit && row.edit !== "remove" ? row.edit.rate : text(row.saved)),
    organizationNote: (row: DraftRow<OrganizationEdit>) => (row.edit && row.edit !== "remove" ? row.edit.note : (row.saved?.note ?? "")),
    eventRate: (row: DraftRow<EventEdit>) => (row.edit && row.edit !== "remove" ? row.edit.rate : text(row.saved)),
    setPlatform,
    undoPlatform: () => {
      setPlatform(undefined);
      setRowOpen("platform", false);
    },
    editOrganization: (row: DraftRow<OrganizationEdit>, change: Partial<{ rate: string; note: string }>) =>
      setOrganizations((current) => ({
        ...current,
        [row.id]: { rate: change.rate ?? (row.edit && row.edit !== "remove" ? row.edit.rate : text(row.saved)), note: change.note ?? (row.edit && row.edit !== "remove" ? row.edit.note : (row.saved?.note ?? "")) },
      })),
    editEvent: (id: string, rate: string) => setEvents((current) => ({ ...current, [id]: { rate } })),
    addOrganization: (id: string) => {
      setOrganizations((current) => ({ ...current, [id]: { rate: platformText, note: "" } }));
      setRowOpen(`org:${id}`, true);
    },
    addEvent: (id: string) => {
      setEvents((current) => ({ ...current, [id]: { rate: platformText } }));
      setRowOpen(`event:${id}`, true);
    },
    /** Marks a saved row for removal, or drops an added row. */
    removeOrganization: (row: DraftRow<OrganizationEdit>) => {
      setRowOpen(`org:${row.id}`, false);
      setOrganizations((current) => {
        const next = { ...current };
        if (row.saved) next[row.id] = "remove";
        else delete next[row.id];
        return next;
      });
    },
    removeEvent: (row: DraftRow<EventEdit>) => {
      setRowOpen(`event:${row.id}`, false);
      setEvents((current) => {
        const next = { ...current };
        if (row.saved) next[row.id] = "remove";
        else delete next[row.id];
        return next;
      });
    },
    undoOrganization: (id: string) => {
      setRowOpen(`org:${id}`, false);
      setOrganizations((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    },
    undoEvent: (id: string) => {
      setRowOpen(`event:${id}`, false);
      setEvents((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    },
    reset,
    /** Platform rate to compare own rates against: the typed one once valid. */
    platformBp: draftPlatformBp,
    savedPlatformBp,
    resolveSaved: (event: FeeRateEventDto) => resolve(event, false),
    resolveDraft: (event: FeeRateEventDto) => resolve(event, true),
    /** A row stays open while it is being edited or still has an error. */
    isRowOpen: (key: string) => {
      const [kind, id] = key.split(":");
      const hasError = kind === "platform" ? Boolean(errors.platform) : kind === "org" ? Boolean(errors[`org:${id}`] ?? errors[`org-note:${id}`]) : Boolean(errors[`event:${id}`]);
      return openRows.has(key) || hasError;
    },
    openRow: (key: string) => setRowOpen(key, true),
    closeRow: (key: string) => setRowOpen(key, false),
    isOrganizationChanged,
    isEventChanged,
    /** Only the rows that differ from what is saved. */
    toChanges: (): FeeRateChangesInput => ({
      platform_bp: changedPlatform && platform !== undefined ? parseFeeRatePercent(platform) : null,
      organizations: changedOrganizations.map((row) =>
        row.edit === "remove" || !row.edit
          ? { id: row.id, rate_bp: null, note: null }
          : { id: row.id, rate_bp: parseFeeRatePercent(row.edit.rate), note: row.edit.note.trim() },
      ),
      events: changedEvents.map((row) =>
        row.edit === "remove" || !row.edit ? { id: row.id, rate_bp: null } : { id: row.id, rate_bp: parseFeeRatePercent(row.edit.rate) },
      ),
    }),
  };
}

export type FeeRateDraft = ReturnType<typeof useFeeRateDraft>;
export type OrganizationDraftRow = FeeRateDraft["organizationRows"][number];
export type EventDraftRow = FeeRateDraft["eventRows"][number];
