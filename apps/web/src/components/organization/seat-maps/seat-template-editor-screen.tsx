"use client";

import { useApiErrorMessage } from "@/hooks/use-api-error-message";
import { useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Eraser, Grid2X2, Pencil, Plus, Redo2, SquareMousePointer, Trash2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { useRouter } from "@/i18n/navigation";
import { orgEventEditorPath } from "@/config/org-routes";
import { useSeatTemplateEditor } from "@/hooks/use-seat-template-editor";
import { getTemplateIssues, normalizeSeatTemplate, type SeatTemplateDocument } from "@/lib/organization/seat-template";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { loadOrgSeatTemplate, saveOrgSeatTemplate } from "@/services/org-seat-template-service";
import { cn } from "@/lib/cn";
import { useOrgWorkspace } from "../org-workspace-context";
import { OrgCapabilityGate, OrgPageContainer } from "../org-page";
import { SkeletonBlock } from "../ui/skeleton-block";
import { CREATOR_INPUT } from "../event-creator/creator-fields";
import { useSeatMapsCopy, type SeatMapsCopy } from "./seat-maps-copy";
import { SeatTemplateCanvas, SeatTemplateSummary } from "./seat-template-canvas";
import { SeatTemplateInspector } from "./seat-template-inspector";

const ISSUE_COPY = { name: "issueName", noZones: "issueNoZones", zoneName: "issueZoneName", noSeats: "issueNoSeats", labels: "issueLabels", capacity: "issueCapacity" } as const;
const subscribeDesktop = (listener: () => void) => { const query = window.matchMedia("(min-width: 1024px)"); query.addEventListener("change", listener); return () => query.removeEventListener("change", listener); };
const getDesktop = () => window.matchMedia("(min-width: 1024px)").matches;
const serverDesktop = () => false;

/** Resolve the same template source used by event creation step three. */
export function SeatTemplateEditorScreen({ templateId }: { templateId?: string }) {
  const t = useSeatMapsCopy();
  const { membership } = useOrgWorkspace();
  const query = useQuery({ queryKey: ["org-seat-templates", membership.organization.id, templateId], queryFn: () => loadOrgSeatTemplate(templateId ?? ""), retry: false, enabled: Boolean(templateId) });
  const [blank] = useState<SeatTemplateDocument>(() => ({ id: "", name: "", zones: [], seats: [], isLocked: false, usedByEventCount: 0 }));
  const initial = templateId ? query.data?.data : blank;
  return <OrgCapabilityGate capability="createEvents"><OrgPageContainer>
    {templateId && query.isPending && <div role="status" className="flex flex-col gap-lg"><h1 className="text-headline-lg">{t.title}</h1><p>{t.loading}</p><SkeletonBlock className="h-64" /></div>}
    {templateId && query.isError && <div role="alert" className="flex flex-col items-start gap-lg bg-danger-surface p-xl"><h1 className="text-headline-lg">{t.title}</h1><p>{t.loadError}</p><Button variant="secondary" size="compact" onClick={() => void query.refetch()} disabled={query.isFetching}>{t.retry}</Button></div>}
    {templateId && query.isSuccess && !initial && <><h1 className="text-headline-lg">{t.title}</h1><p>{t.notFound}</p><ButtonLink href="/org/seat-maps" variant="secondary" size="compact" className="self-start">{t.back}</ButtonLink></>}
    {initial && <Editor key={templateId ?? "new"} initial={normalizeSeatTemplate(initial)} t={t} />}
  </OrgPageContainer></OrgCapabilityGate>;
}

function Editor({ initial, t }: { initial: SeatTemplateDocument; t: SeatMapsCopy }) {
  const search = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { membership } = useOrgWorkspace();
  const desktop = useSyncExternalStore(subscribeDesktop, getDesktop, serverDesktop);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error" | "locked">("idle");
  const saving = useRef(false);
  const editor = useSeatTemplateEditor(initial, desktop && saveState !== "saving");
  const [rowsOpen, setRowsOpen] = useState(false);
  const returnToCreator = search.get("returnTo") === "event-creator";
  const returnPath = returnToCreator ? `${orgEventEditorPath(search.get("eventId") ?? "new")}?step=3` : "/org/seat-maps";
  const zone = editor.document.zones.find((entry) => entry.id === editor.zoneId);
  const issues = getTemplateIssues(editor.document);
  const apiMessage = useApiErrorMessage();
  const [saveRefusal, setSaveRefusal] = useState<string | null>(null);
  const addZone = () => { editor.addZone(t.newZone); setRowsOpen(true); };
  const save = async () => {
    if (saving.current || !editor.valid || !editor.editable) return;
    saving.current = true; setSaveState("saving");
    try {
      const template = { ...editor.document, name: editor.document.name.trim(), zones: editor.document.zones.map((entry) => ({ ...entry, name: entry.name.trim() })), seats: editor.document.seats.map((seat) => ({ ...seat, label: seat.label.trim() })) };
      const saved = await saveOrgSeatTemplate(template);
      editor.markSaved(); setSaveState("saved");
      await queryClient.invalidateQueries({ queryKey: ["org-seat-templates", membership.organization.id] });
      router.push(returnToCreator ? `${returnPath}&template=${encodeURIComponent(saved.data.id)}` : "/org/seat-maps");
    } catch (error) { setSaveRefusal(apiMessage(error)); setSaveState(isApiError(error) && error.code === API_ERROR_CODES.seatMapLocked ? "locked" : "error"); } finally { saving.current = false; }
  };
  return <>
    <header className="flex flex-col gap-lg"><ButtonLink href={returnPath} variant="secondary" size="compact" className="self-start"><ArrowLeft className="size-5" strokeWidth={1.75} aria-hidden />{returnToCreator ? t.backCreator : t.back}</ButtonLink>
      <div className="flex flex-col gap-lg sm:flex-row sm:items-start sm:justify-between"><div className="min-w-0"><h1 className="break-words text-headline-lg">{initial.isLocked ? initial.name : initial.id ? t.editTitle : t.newTitle}</h1><p className="mt-md max-w-reading-max text-body-sm text-ink-muted">{t.intro}</p></div>
        {desktop && !initial.isLocked && !editor.buyerView && <Button size="compact" className="shrink-0 self-start" disabled={!editor.valid || saveState === "saving"} aria-describedby={!editor.valid ? "template-validation" : "template-save-hint"} onClick={() => void save()}>{saveState === "saving" ? t.saving : returnToCreator ? t.saveReturn : t.save}</Button>}
      </div>
      {desktop && !initial.isLocked && !editor.buyerView && <div className="flex max-w-reading-max flex-col gap-sm"><label htmlFor="template-name" className="text-label-md">{t.name}</label><input id="template-name" className={CREATOR_INPUT} value={editor.document.name} maxLength={160} onChange={(event) => editor.change((current) => ({ ...current, name: event.target.value }))} aria-required="true" autoFocus /><p id="template-save-hint" className="text-body-sm text-ink-subtle">{editor.dirty ? t.unsaved : t.savedHint}</p></div>}
    </header>
    {!desktop && <p className="bg-surface p-lg text-body-sm">{t.desktop}</p>}
    {initial.isLocked && <p className="bg-warning-surface p-lg text-body-sm">{t.lockNotice}</p>}
    {saveState === "error" && <p role="alert" className="bg-danger-surface p-lg text-body-sm text-danger">{saveRefusal ?? t.saveError}</p>}
    {saveState === "locked" && <p role="alert" className="bg-danger-surface p-lg text-body-sm text-danger">{t.lockNotice}</p>}
    <div className="min-w-0 bg-surface">
      {editor.editable && <div className="border-b border-border p-md"><div className="flex flex-wrap gap-sm" role="group" aria-label={t.canvas}>
        <Button variant="secondary" size="compact" onClick={addZone}><Plus className="size-5" strokeWidth={1.75} aria-hidden />{t.addZone}</Button>
        <Button variant="tertiary" size="compact" disabled={zone?.type !== "SEATED"} aria-describedby={zone?.type !== "SEATED" ? "seat-tools-help" : undefined} onClick={() => { setRowsOpen(true); requestAnimationFrame(() => document.getElementById("map-rows")?.focus()); }}><Grid2X2 className="size-5" strokeWidth={1.75} aria-hidden />{t.addRows}</Button>
        <Button variant="tertiary" size="compact" disabled={!zone?.seatCount} onClick={editor.clearSeats}><Eraser className="size-5" strokeWidth={1.75} aria-hidden />{t.clearSeats}</Button>
        <Button variant="tertiary" size="compact" aria-pressed={editor.multiSelect} className={cn(editor.multiSelect && "bg-ink text-on-ink")} onClick={() => editor.setMultiSelect(!editor.multiSelect)}><SquareMousePointer className="size-5" strokeWidth={1.75} aria-hidden />{t.multi}</Button>
        <Button variant="tertiary" size="compact" disabled={!editor.selectedIds.length} aria-describedby={!editor.selectedIds.length ? "seat-tools-help" : undefined} onClick={editor.removeSeats}><Trash2 className="size-5" strokeWidth={1.75} aria-hidden />{t.deleteSeats}</Button>
        <Button variant="tertiary" size="compact" disabled={editor.selectedIds.length !== 1} aria-describedby={editor.selectedIds.length !== 1 ? "seat-tools-help" : undefined} onClick={() => document.getElementById("map-seat-label")?.focus()}><Pencil className="size-5" strokeWidth={1.75} aria-hidden />{t.rename}</Button>
        <Button variant="tertiary" size="compact" disabled={!editor.canUndo} onClick={editor.undo}><Undo2 className="size-5" strokeWidth={1.75} aria-hidden />{t.undo}</Button>
        <Button variant="tertiary" size="compact" disabled={!editor.canRedo} onClick={editor.redo}><Redo2 className="size-5" strokeWidth={1.75} aria-hidden />{t.redo}</Button>
      </div><p id="seat-tools-help" className="mt-sm text-body-sm text-ink-subtle">{t.seatHint} {editor.multiSelect && t.selectionHint}</p></div>}
      <div className={cn("grid min-w-0 grid-cols-1", editor.editable && "lg:grid-cols-[minmax(0,1fr)_var(--spacing-inspector-width)]")}>
        <div className="min-w-0"><SeatTemplateCanvas editor={editor} t={t} readOnly={!desktop} /><SeatTemplateSummary document={editor.document} t={t} /></div>
        {editor.editable && <SeatTemplateInspector editor={editor} t={t} rowsOpen={rowsOpen} />}
      </div>
    </div>
    <section className="flex flex-col gap-lg"><h2 className="text-headline-sm">{t.listZones}</h2><ol className="divide-y divide-border bg-surface px-lg">{editor.document.zones.map((entry) => <li key={entry.id} className="flex flex-wrap items-center justify-between gap-md py-md text-body-sm"><span className="flex min-w-0 items-center gap-md"><span className="size-lg shrink-0 rounded-sm border border-border-strong" style={{ backgroundColor: entry.color }} aria-hidden /><span className="break-words">{editor.editable ? <button type="button" className="min-h-tap-min text-left underline underline-offset-4" onClick={() => editor.chooseZone(entry.id)}>{entry.name}</button> : entry.name}</span></span><span className="text-ink-muted">{entry.type === "SEATED" ? `${entry.seatCount} ${t.seatUnit}` : `${entry.capacity ?? 0} ${t.capacityUnit}`} · {entry.type === "SEATED" ? t.seated : t.ga}</span></li>)}</ol></section>
    {desktop && !initial.isLocked && issues.length > 0 && <ul id="template-validation" className="flex flex-col gap-xs text-body-sm text-danger">{issues.map((issue) => <li key={issue}>{t[ISSUE_COPY[issue]]}</li>)}</ul>}
  </>;
}
