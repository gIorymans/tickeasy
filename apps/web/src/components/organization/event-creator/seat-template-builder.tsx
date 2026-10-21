"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { useRouter } from "@/i18n/navigation";
import { orgEventEditorPath } from "@/config/org-routes";
import { isPositiveInteger, type DraftZone } from "@/lib/organization/event-ticketing";
import { saveOrgSeatTemplate } from "@/services/org-seat-template-service";
import { useOrgWorkspace } from "../org-workspace-context";
import { OrgCapabilityGate, OrgPageContainer } from "../org-page";
import { CREATOR_INPUT } from "./creator-fields";
import { SeatTemplatePreview } from "./seat-template-preview";
import { TicketField, TicketNumberField } from "./ticketing-fields";
import { useTicketingCopy } from "./ticketing-copy";

type BuilderZone = DraftZone & { rows: number | null; columns: number | null };

/** Minimal row/zone builder for the creation handoff; the full canvas tools belong to TASK 09. */
export function SeatTemplateBuilder() {
  const t = useTicketingCopy();
  const { membership } = useOrgWorkspace();
  const router = useRouter();
  const queryClient = useQueryClient();
  const search = useSearchParams();
  const [name, setName] = useState("");
  const [zones, setZones] = useState<BuilderZone[]>([]);
  const [state, setState] = useState<"idle" | "saving" | "error">("idle");
  const returnPath = search.get("returnTo") === "event-creator" ? `${orgEventEditorPath(search.get("eventId") ?? "new")}?step=3` : "/org/seat-maps";
  const valid = name.trim() && zones.length > 0 && zones.every((zone) => zone.name.trim() && (zone.type === "GA" ? isPositiveInteger(zone.capacity) : isPositiveInteger(zone.rows) && isPositiveInteger(zone.columns) && isPositiveInteger(zone.seatCount)));
  const update = (index: number, patch: Partial<BuilderZone>) => setZones((current) => current.map((zone, i) => { if (i !== index) return zone; const next = { ...zone, ...patch }; return { ...next, seatCount: next.type === "SEATED" ? (next.rows ?? 0) * (next.columns ?? 0) : 0 }; }));
  const add = (type: BuilderZone["type"]) => setZones((current) => [...current, { id: crypto.randomUUID(), name: "", type, color: `var(--color-zone-preset-${current.length % 7 + 1})`, capacity: null, seatCount: 0, rows: null, columns: null }]);
  const save = async () => {
    if (!valid || state === "saving") return;
    setState("saving");
    try {
      const template = { id: crypto.randomUUID(), name: name.trim(), zones: zones.map((zone) => ({ id: zone.id, name: zone.name, color: zone.color, type: zone.type, capacity: zone.capacity, seatCount: zone.seatCount })) };
      await saveOrgSeatTemplate(membership.organization.id, template);
      await queryClient.invalidateQueries({ queryKey: ["org-seat-templates", membership.organization.id] });
      router.push(returnPath.startsWith("/org/event-editor/") ? `${returnPath}&template=${encodeURIComponent(template.id)}` : returnPath);
    } catch { setState("error"); }
  };
  return <OrgCapabilityGate capability="createEvents"><OrgPageContainer>
    <header className="flex flex-col gap-md"><ButtonLink variant="tertiary" size="compact" href={returnPath} className="self-start">{t.back}</ButtonLink><h1 className="text-headline-lg">{t.builderTitle}</h1><p className="max-w-reading-max text-body-sm text-ink-muted">{t.builderHint}</p></header>
    <div className="bg-surface p-lg lg:hidden"><p className="mb-xl text-body-md">{t.desktopOnly}</p><SeatTemplatePreview zones={zones} /></div>
    <div className="hidden min-w-0 gap-xl lg:grid lg:grid-cols-12">
      <div className="col-span-7 flex min-w-0 flex-col gap-lg bg-surface p-xl"><h2 className="text-label-lg">{t.mapPreview}</h2><SeatTemplatePreview zones={zones} /></div>
      <form noValidate onSubmit={(event) => { event.preventDefault(); void save(); }} className="col-span-5 flex min-w-0 flex-col gap-xl bg-surface p-xl">
        <TicketField id="template-name" label={t.templateName}><input id="template-name" value={name} onChange={(event) => setName(event.target.value)} className={CREATOR_INPUT} /></TicketField>
        {zones.map((zone, index) => <fieldset key={zone.id} className="flex min-w-0 flex-col gap-lg border-t border-border pt-lg"><legend className="text-label-md">{zone.type === "GA" ? t.ga : t.seated} · {index + 1}</legend><TicketField id={`template-zone-${index}`} label={t.zoneName}><input id={`template-zone-${index}`} value={zone.name} onChange={(event) => update(index, { name: event.target.value })} className={CREATOR_INPUT} /></TicketField>
          {zone.type === "GA" ? <TicketNumberField id={`template-capacity-${index}`} label={t.capacity} value={zone.capacity} onChange={(capacity) => update(index, { capacity })} /> : <div className="grid min-w-0 gap-lg sm:grid-cols-2"><TicketNumberField id={`template-rows-${index}`} label={t.rows} value={zone.rows} onChange={(rows) => update(index, { rows })} /><TicketNumberField id={`template-columns-${index}`} label={t.columns} value={zone.columns} onChange={(columns) => update(index, { columns })} /></div>}
          <Button variant="tertiary" size="compact" className="self-start text-danger" onClick={() => setZones((current) => current.filter((entry) => entry.id !== zone.id))}>{t.removeZone}</Button>
        </fieldset>)}
        <div className="flex flex-wrap gap-md"><Button variant="secondary" size="compact" onClick={() => add("SEATED")}>{t.addSeated}</Button><Button variant="secondary" size="compact" onClick={() => add("GA")}>{t.addZone}</Button></div>
        {!valid && <p id="template-validation" className="text-body-sm text-danger">{t.builderRequired}</p>}{state === "error" && <p role="alert" className="text-body-sm text-danger">{t.templateError}</p>}
        <p className="text-body-sm text-ink-subtle">{t.local}</p><Button type="submit" size="compact" className="self-start" disabled={!valid || state === "saving"} aria-describedby={!valid ? "template-validation" : undefined}>{state === "saving" ? t.savingTemplate : t.saveTemplate}</Button>
      </form>
    </div>
  </OrgPageContainer></OrgCapabilityGate>;
}
