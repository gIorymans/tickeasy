"use client";

import type { DraftZone } from "@/lib/organization/event-ticketing";
import { getTemplateLayout, type TemplateSeat } from "@/lib/organization/seat-template";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import { useTicketingCopy } from "./ticketing-copy";

/** Schematic zone preview is accompanied by the complete accessible inventory list. */
export function SeatTemplatePreview({ zones, seats }: { zones: DraftZone[]; seats?: TemplateSeat[] }) {
  const t = useTicketingCopy();
  const { formatCount } = useOrgFormatters();
  if (!zones.length) return <p className="border-y border-border py-xl text-body-sm text-ink-muted">{t.mapEmpty}</p>;
  const layout = seats ? getTemplateLayout({ id: "preview", name: "", zones, seats, isLocked: false, usedByEventCount: 0 }) : null;
  return <figure className="flex min-w-0 flex-col gap-lg" aria-label={t.mapPreview}>
    {layout && seats ? <div className="rounded-md bg-neutral p-lg"><svg viewBox={`0 0 ${layout.width} ${layout.height}`} className="block max-h-96 w-full" role="img" aria-label={t.mapPreview}>
      <rect x={48} y={24} width={544} height={40} rx={4} fill="var(--color-surface)" stroke="var(--color-border-strong)" /><text x={320} y={49} textAnchor="middle" fontSize={14} fill="var(--color-ink)">{t.stage}</text>
      {layout.zones.map((zone, index) => <g key={zone.id}><rect x={zone.x} y={zone.y} width={zone.width} height={zone.height} rx={4} fill="var(--color-surface)" stroke={zone.color} /><text x={zone.x + 16} y={zone.y + 24} fontSize={14} fill="var(--color-ink)">{index + 1}. {zone.name}</text>{zone.type === "GA" && <text x={zone.x + zone.width / 2} y={zone.y + 72} textAnchor="middle" fontSize={14} fill="var(--color-ink-muted)">{formatCount(zone.capacity ?? 0)} · {t.ga}</text>}</g>)}
      {seats.map((seat) => <rect key={seat.id} x={seat.x} y={seat.y} width={28} height={28} rx={4} fill={zones.find((zone) => zone.id === seat.zoneId)?.color}><title>{seat.label}</title></rect>)}
    </svg></div> : <div className="rounded-md bg-neutral p-lg"><svg viewBox={`0 0 480 ${72 + Math.ceil(zones.length / 2) * 116}`} className="block w-full" role="img" aria-label={t.mapPreview}>
      <rect x="96" y="8" width="288" height="36" rx="4" fill="var(--color-surface)" stroke="var(--color-border-strong)" /><text x="240" y="31" textAnchor="middle" fontSize="14" fill="var(--color-ink)">{t.stage}</text>
      {zones.map((zone, index) => { const x = 8 + (index % 2) * 240; const y = 68 + Math.floor(index / 2) * 116; return <g key={zone.id}>
        <rect x={x} y={y} width="224" height="100" rx="4" fill="var(--color-surface)" stroke={zone.color} strokeWidth="2" />
        <text x={x + 112} y={y + 24} textAnchor="middle" fontSize="14" fill="var(--color-ink)">{index + 1}</text>
        {zone.type === "SEATED" ? Array.from({ length: Math.min(zone.seatCount, 21) }, (_, seat) => <rect key={seat} x={x + 14 + (seat % 7) * 28} y={y + 36 + Math.floor(seat / 7) * 20} width="20" height="12" rx="2" fill={zone.color} />) : <text x={x + 112} y={y + 64} textAnchor="middle" fontSize="14" fill="var(--color-ink)">{formatCount(zone.capacity ?? 0)} {t.tickets}</text>}
      </g>; })}
    </svg></div>}
    <figcaption><ol className="divide-y divide-border">{zones.map((zone, index) => <li key={zone.id} className="flex flex-wrap items-center justify-between gap-md py-md text-body-sm"><span className="flex min-w-0 items-center gap-sm"><span className="size-lg shrink-0 rounded-sm" style={{ backgroundColor: zone.color }} aria-hidden /><span className="break-words">{index + 1}. {zone.name || t.zoneName}</span></span><span className="tabular-nums text-ink-muted">{zone.type === "SEATED" ? `${formatCount(zone.seatCount)} ${t.seats}` : `${formatCount(zone.capacity ?? 0)} ${t.tickets} · ${t.ga}`}</span></li>)}</ol></figcaption>
  </figure>;
}
