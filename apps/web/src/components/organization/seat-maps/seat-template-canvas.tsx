"use client";

import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { TransformComponent, TransformWrapper, type ReactZoomPanPinchRef } from "react-zoom-pan-pinch";
import { Eye, Minus, Plus, Pencil, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { getTemplateLayout, hasLowZoneContrast, SEAT_SIZE, type SeatTemplateDocument } from "@/lib/organization/seat-template";
import type { SeatTemplateEditor } from "@/hooks/use-seat-template-editor";
import { useOrgFormatters } from "@/hooks/use-org-formatters";
import type { SeatMapsCopy } from "./seat-maps-copy";

interface CanvasProps { editor: SeatTemplateEditor; t: SeatMapsCopy; readOnly: boolean }

/** Real template geometry; no animation or momentum is applied while panning or zooming. */
export function SeatTemplateCanvas({ editor, t, readOnly }: CanvasProps) {
  const { formatCount } = useOrgFormatters();
  const transform = useRef<ReactZoomPanPinchRef>(null);
  const canvas = useRef<HTMLElement>(null);
  const [scale, setScale] = useState(1);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number } | null>(null);
  const layout = useMemo(() => getTemplateLayout(editor.document, editor.origins), [editor.document, editor.origins]);
  const selected = new Set(editor.selectedIds);
  /** Whole-zone drag: preview with a transform, commit one history step on release (snapped to 4px). */
  const startDrag = (event: ReactPointerEvent, id: string) => {
    if (event.button !== 0) return;
    event.stopPropagation();
    const startX = event.clientX, startY = event.clientY;
    let moved = false, last = { dx: 0, dy: 0 };
    const snap = (value: number) => Math.round(value / 4) * 4;
    const move = (e: PointerEvent) => {
      const dx = snap((e.clientX - startX) / scale), dy = snap((e.clientY - startY) / scale);
      if (!moved && Math.abs(e.clientX - startX) + Math.abs(e.clientY - startY) < 4) return;
      moved = true; last = { dx, dy }; setDrag({ id, dx, dy });
    };
    const up = () => {
      window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up);
      setDrag(null);
      if (moved && (last.dx || last.dy)) editor.moveZone(id, last.dx, last.dy);
    };
    window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  };
  const keyboard = (event: KeyboardEvent) => {
    if (!editor.editable || (event.target instanceof Element && event.target.matches("input,select,textarea,button"))) return;
    if (!selected.size) return;
    const directions: Record<string, [number, number]> = { ArrowLeft: [-4, 0], ArrowRight: [4, 0], ArrowUp: [0, -4], ArrowDown: [0, 4] };
    if (directions[event.key]) { event.preventDefault(); editor.moveSeats(...directions[event.key]); }
    if (event.key === "Delete" || event.key === "Backspace") { event.preventDefault(); editor.removeSeats(); requestAnimationFrame(() => canvas.current?.focus({ preventScroll: true })); }
  };
  return <section ref={canvas} tabIndex={editor.editable ? 0 : undefined} aria-label={t.canvas} className="flex min-w-0 flex-col" onKeyDown={keyboard}>
    <div className="flex flex-wrap items-center justify-between gap-sm border-b border-border bg-surface p-md">
      <div className="flex flex-wrap items-center gap-sm"><Button variant="tertiary" size="compact" disabled={scale <= 0.75} onClick={() => transform.current?.zoomOut(0.25, 0)} aria-label={t.zoomOut}><Minus className="size-5" strokeWidth={1.75} aria-hidden />{t.zoomOut}</Button><output aria-label={t.zoom} className="min-w-12 text-center text-label-md tabular-nums">{Math.round(scale * 100)}%</output><Button variant="tertiary" size="compact" disabled={scale >= 2} onClick={() => transform.current?.zoomIn(0.25, 0)} aria-label={t.zoomIn}><Plus className="size-5" strokeWidth={1.75} aria-hidden />{t.zoomIn}</Button></div>
      <Button variant="secondary" size="compact" aria-pressed={editor.buyerView} onClick={() => editor.setBuyerView(!editor.buyerView)}>{editor.buyerView ? <Pencil className="size-5" strokeWidth={1.75} aria-hidden /> : <Eye className="size-5" strokeWidth={1.75} aria-hidden />}{editor.buyerView ? t.edit : t.buyer}</Button>
    </div>
    {editor.buyerView && <div className="flex flex-wrap items-center gap-lg bg-surface px-lg py-md text-body-sm"><span className="flex items-center gap-sm"><span className="size-5 rounded-sm border border-border-strong bg-seat-unavailable" aria-hidden />{t.unavailable}</span><p className="text-ink-muted">{t.buyerHint}</p></div>}
    <div className="overflow-hidden bg-neutral">
      <TransformWrapper ref={transform} initialScale={1} minScale={0.75} maxScale={2} limitToBounds centerZoomedOut doubleClick={{ disabled: true }} wheel={{ activationKeys: ["Control", "Meta"], step: 0.1 }} panning={{ velocityDisabled: true, excluded: editor.editable ? ["seat-control", "zone-control"] : [] }} onTransform={(_, state) => setScale(state.scale)}>
        <TransformComponent wrapperStyle={{ width: "100%", height: "480px" }} contentStyle={{ padding: "var(--spacing-lg)" }}>
          <svg width={layout.width} height={layout.height} viewBox={`0 0 ${layout.width} ${layout.height}`} className="block select-none" role="group" aria-label={t.canvas} aria-describedby={!readOnly && !editor.document.isLocked ? "seat-keyboard-help" : undefined}>
            <rect x={48} y={24} width={544} height={40} rx={4} className="fill-surface stroke-border-strong" />
            <text x={320} y={49} textAnchor="middle" className="fill-ink text-label-md">{t.stage}</text>
            {layout.zones.map((zone) => {
              const dragging = drag?.id === zone.id;
              const offset = dragging ? `translate(${drag.dx} ${drag.dy})` : undefined;
              const movable = editor.editable;
              return <g key={zone.id} className="group/zone" transform={offset}>
                <rect x={zone.x} y={zone.y} width={zone.width} height={zone.height} rx={4} className={cn("fill-surface zone-control", movable && "cursor-move")} stroke={editor.zoneId === zone.id && editor.editable ? "var(--color-info)" : "var(--color-border)"} strokeWidth={editor.zoneId === zone.id && editor.editable ? 2 : 1} vectorEffect="non-scaling-stroke" onPointerDown={movable ? (event) => startDrag(event, zone.id) : undefined} />
                <g className={cn("zone-control outline-none focus-visible:outline-2 focus-visible:outline-info", movable ? "cursor-move" : "cursor-pointer")} role={editor.editable ? "button" : undefined} tabIndex={editor.editable ? 0 : undefined} aria-label={`${t.zone}: ${zone.name}`} onPointerDown={movable ? (event) => startDrag(event, zone.id) : undefined} onClick={() => { if (editor.editable) editor.chooseZone(zone.id); }} onKeyDown={(event) => { if (editor.editable && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); editor.chooseZone(zone.id); } }}>
                  <rect x={zone.x + 12} y={zone.y + 12} width={16} height={16} rx={4} fill={zone.color} />
                  <text x={zone.x + 36} y={zone.y + 25} className="fill-ink text-label-sm">{(() => { const max = zone.seatCount ? 52 : 26; return zone.name.length > max ? `${zone.name.slice(0, max)}…` : zone.name; })()}</text>
                </g>
                {zone.type === "GA" && <text x={zone.x + zone.width / 2} y={zone.y + 72} textAnchor="middle" className="fill-ink-muted text-body-sm">{formatCount(zone.capacity ?? 0)} · {t.ga}</text>}
                {editor.document.seats.map((seat, index) => {
                  if (seat.zoneId !== zone.id) return null;
                  const unavailable = editor.buyerView && index % 9 === 0;
                  const active = selected.has(seat.id) && editor.editable;
                  return <g key={seat.id} data-seat-id={seat.id} className="seat-control cursor-pointer outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-info" role={editor.editable ? "button" : undefined} tabIndex={editor.editable ? 0 : undefined} aria-label={`${zone.name} · ${t.seatUnit} ${seat.label}`} aria-pressed={editor.editable ? active : undefined} onClick={(event) => editor.chooseSeat(seat, event.shiftKey)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); editor.chooseSeat(seat, event.shiftKey); } }}>
                    <title>{`${zone.name} · ${seat.label}${unavailable ? ` · ${t.unavailable}` : ""}`}</title>
                    <rect x={seat.x} y={seat.y} width={SEAT_SIZE} height={SEAT_SIZE} rx={4} fill={unavailable ? "var(--color-seat-unavailable)" : zone.color} stroke={active ? "var(--color-info)" : hasLowZoneContrast(zone.color) ? "var(--color-ink-subtle)" : "none"} strokeWidth={active ? 2 : 1} vectorEffect="non-scaling-stroke" />
                    {unavailable ? <path d={`M${seat.x + 8} ${seat.y + 20}l12 -12`} className="stroke-ink-muted" strokeWidth={1.5} /> : scale >= 1 && <text x={seat.x + 14} y={seat.y + 18} textAnchor="middle" className="pointer-events-none fill-on-ink text-label-sm" style={hasLowZoneContrast(zone.color) ? { fill: "var(--color-ink)" } : undefined}>{seat.label.length <= 4 ? seat.label : `${seat.label.slice(0, 3)}…`}</text>}
                  </g>;
                })}
                {editor.editable && !dragging && <g className="zone-control cursor-pointer opacity-0 outline-none group-hover/zone:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-info" role="button" tabIndex={0} aria-label={`${t.removeZoneHover}: ${zone.name}`} onPointerDown={(event) => event.stopPropagation()} onClick={() => editor.setRemoveZoneId(zone.id)} onKeyDown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); editor.setRemoveZoneId(zone.id); } }}>
                  <title>{t.removeZoneHover}</title>
                  <rect x={zone.x + zone.width - 32} y={zone.y + 6} width={26} height={26} rx={4} className="fill-surface stroke-border-strong" />
                  <Trash2 x={zone.x + zone.width - 28} y={zone.y + 10} width={18} height={18} strokeWidth={1.75} className="text-danger" aria-hidden />
                </g>}
              </g>;
            })}
            {!editor.document.zones.length && <text x={320} y={200} textAnchor="middle" className="fill-ink-muted text-body-sm">{t.canvasEmpty}</text>}
          </svg>
        </TransformComponent>
      </TransformWrapper>
    </div>
    <div className="flex flex-col gap-sm border-t border-border bg-surface p-lg text-body-sm text-ink-subtle"><p>{t.zoomHint}{editor.editable && ` ${t.dragHint}`}</p>{!readOnly && !editor.document.isLocked && <p id="seat-keyboard-help">{t.keyboard}</p>}</div>
  </section>;
}

/** The summary stays visible below both the editable canvas and the mobile read-only map. */
export function SeatTemplateSummary({ document, t }: { document: SeatTemplateDocument; t: SeatMapsCopy }) {
  const { formatCount } = useOrgFormatters();
  const figures = [[t.zones, document.zones.length], [t.seats, document.seats.length], [t.general, document.zones.reduce((total, zone) => total + (zone.type === "GA" ? zone.capacity ?? 0 : 0), 0)]] as const;
  return <section aria-label={t.summary} className="border-t-2 border-border-strong bg-surface px-lg"><dl className="grid gap-md divide-y divide-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">{figures.map(([label, value]) => <div key={label} className="flex flex-col gap-sm py-lg sm:px-lg"><dt className="text-body-sm text-ink-muted">{label}</dt><dd className="text-price-md tabular-nums">{formatCount(value)}</dd></div>)}</dl></section>;
}
