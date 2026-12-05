"use client";

import { useEffect, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { useQuery } from "@tanstack/react-query";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { emptyTicketing, newTicketClass, withAvailableSeatTypes, withDerivedQuantities, type DraftTicketClass, type DraftTicketing } from "@/lib/organization/event-ticketing";
import { loadOrgSeatTemplates } from "@/services/org-seat-template-service";
import { useOrgWorkspace } from "@/components/organization/org-workspace-context";

/** Draft mutations and organization-scoped template loading for the ticketing editor. */
export function useDraftTicketing() {
  const { membership } = useOrgWorkspace();
  const { control, setValue, getValues } = useFormContext<EventDraftValues>();
  const value = useWatch({ control, name: "ticketing" }) ?? emptyTicketing();
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [pendingTemplate, setPendingTemplate] = useState<string | null>(null);
  const templates = useQuery({ queryKey: ["org-seat-templates", membership.organization.id], queryFn: () => loadOrgSeatTemplates(), retry: false });
  // Classes always issue exactly the capacity of their zones.
  const write = (next: DraftTicketing) => setValue("ticketing", withDerivedQuantities(withAvailableSeatTypes(next)), { shouldDirty: true });
  // Drafts saved under earlier type and quantity rules are corrected when the step opens.
  useEffect(() => {
    const current = getValues("ticketing");
    if (!current) return;
    const next = withDerivedQuantities(withAvailableSeatTypes(current));
    if (next !== current) setValue("ticketing", next, { shouldDirty: true });
  }, [value, getValues, setValue]);
  const updateClass = (index: number, patch: Partial<DraftTicketClass>) => { const current = getValues("ticketing"); write({ ...current, ticketClasses: current.ticketClasses.map((item, i) => i === index ? { ...item, ...patch } : item) }); };
  const applyTemplate = (id: string) => {
    const current = getValues("ticketing");
    const selected = templates.data?.data.find((template) => template.id === id);
    write({ templateId: selected?.id ?? null, zones: selected ? structuredClone(selected.zones) : [], ticketClasses: current.ticketClasses.map((item) => ({ ...item, zones: [] })) });
    setPendingTemplate(null);
  };
  const selectTemplate = (id: string) => {
    if (value.zones.length) setPendingTemplate(id);
    else applyTemplate(id);
  };
  const addClass = () => { const item = newTicketClass(); const current = getValues("ticketing"); write({ ...current, ticketClasses: [...current.ticketClasses, item] }); setExpandedId(item.id); };
  return { value, write, templates, expandedId, setExpandedId, deleteId, setDeleteId, pendingTemplate, setPendingTemplate, applyTemplate, selectTemplate, updateClass, addClass,
    confirmDelete: async () => { const current = getValues("ticketing"); write({ ...current, ticketClasses: current.ticketClasses.filter((item) => item.id !== deleteId) }); setDeleteId(null); },
  };
}
