"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { Link, useRouter } from "@/i18n/navigation";
import { duplicateOrgSeatTemplate, loadOrgSeatTemplates } from "@/services/org-seat-template-service";
import { seatTemplateSummary, type OrgSeatTemplate } from "@/lib/organization/seat-template";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { useOrgWorkspace } from "../org-workspace-context";
import { OrgCapabilityGate, OrgPageContainer } from "../org-page";
import { DataTable, type DataTableColumn } from "../ui/data-table";
import { SkeletonBlock } from "../ui/skeleton-block";
import { StatusTag } from "../ui/status-tag";
import { useSeatMapsCopy } from "./seat-maps-copy";

/** Organization ledger supports locked snapshots and independent duplication. */
export function SeatTemplateListScreen() {
  const t = useSeatMapsCopy();
  const { membership } = useOrgWorkspace();
  const organizationId = membership.organization.id;
  const query = useQuery({ queryKey: ["org-seat-templates", organizationId], queryFn: () => loadOrgSeatTemplates(), retry: false });
  const queryClient = useQueryClient();
  const router = useRouter();
  const { formatCount } = useOrgFormatters();
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [duplicateFailure, setDuplicateFailure] = useState<string | null>(null);
  const apiMessage = useApiErrorMessage();
  const duplicate = async (template: OrgSeatTemplate) => {
    if (duplicatingId) return;
    setDuplicatingId(template.id); setDuplicateFailure(null);
    try {
      const copy = { ...structuredClone(template), id: crypto.randomUUID(), name: `${template.name} · ${t.copySuffix}`, isLocked: false, usedByEventCount: 0 };
      const saved = await duplicateOrgSeatTemplate(template.id, copy);
      await queryClient.invalidateQueries({ queryKey: ["org-seat-templates", organizationId] });
      router.push(`/org/seat-maps/${encodeURIComponent(saved.data.id)}`);
    } catch (error) { setDuplicateFailure(apiMessage(error) ?? t.duplicateError); } finally { setDuplicatingId(null); }
  };
  const name = (template: OrgSeatTemplate) => <Link href={`/org/seat-maps/${encodeURIComponent(template.id)}`} className="inline-flex min-h-tap-min items-center break-words text-label-md underline-offset-4 hover:underline">{template.name}</Link>;
  const status = (template: OrgSeatTemplate) => <StatusTag tone="neutral">{template.isLocked ? t.locked : t.editable}</StatusTag>;
  const columns: DataTableColumn<OrgSeatTemplate>[] = [
    { id: "name", header: t.name, cell: name },
    { id: "zones", header: t.zones, align: "end", cell: (template) => formatCount(seatTemplateSummary(template).zones) },
    { id: "seats", header: t.seats, align: "end", cell: (template) => formatCount(seatTemplateSummary(template).seats) },
    { id: "general", header: t.general, align: "end", cell: (template) => formatCount(seatTemplateSummary(template).general) },
    { id: "usage", header: t.usage, align: "end", cell: (template) => formatCount(template.usedByEventCount) },
    { id: "status", header: t.status, cell: status },
    { id: "actions", header: t.actions, cell: (template) => <Button variant="tertiary" size="compact" disabled={duplicatingId !== null} aria-label={`${t.duplicate}: ${template.name}`} onClick={() => void duplicate(template)}><Copy className="size-5" strokeWidth={1.75} aria-hidden />{duplicatingId === template.id ? t.duplicateBusy : t.duplicate}</Button> },
  ];
  return <OrgCapabilityGate capability="createEvents"><OrgPageContainer>
    <header className="flex flex-col gap-lg sm:flex-row sm:items-start sm:justify-between"><div className="flex max-w-reading-max flex-col gap-md"><h1 className="text-headline-lg">{t.title}</h1><p className="text-body-sm text-ink-muted">{t.intro}</p></div><ButtonLink href="/org/seat-maps/new" size="compact" className="self-start whitespace-nowrap"><Plus className="size-5" strokeWidth={1.75} aria-hidden />{t.create}</ButtonLink></header>
    {query.isPending && <div role="status" className="flex flex-col gap-lg bg-surface p-xl"><p className="text-body-sm">{t.loading}</p><SkeletonBlock className="h-table-row" /><SkeletonBlock className="h-table-row" /></div>}
    {query.isError && <div role="alert" className="flex flex-col items-start gap-lg bg-danger-surface p-xl"><p>{t.loadError}</p><Button variant="secondary" size="compact" disabled={query.isFetching} onClick={() => void query.refetch()}>{t.retry}</Button></div>}
    {query.isSuccess && (query.data.data.length ? <DataTable caption={t.title} columns={columns} rows={query.data.data} getRowKey={(row) => row.id} phoneLayout={{ type: "stack", title: name, status, figureColumnIds: ["zones", "seats", "general", "usage", "actions"] }} stickyTopClassName="top-header-height" /> : <p className="bg-surface p-xl text-body-md">{t.empty}</p>)}
    {duplicateFailure && <p role="alert" className="bg-danger-surface p-lg text-body-sm text-danger">{duplicateFailure}</p>}
  </OrgPageContainer></OrgCapabilityGate>;
}
