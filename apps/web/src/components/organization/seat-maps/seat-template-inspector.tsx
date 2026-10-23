"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import type { SeatTemplateEditor } from "@/hooks/use-seat-template-editor";
import { hasLowZoneContrast, isHexColor, ZONE_COLORS, type SeatNumbering } from "@/lib/organization/seat-template";
import { CREATOR_INPUT } from "../event-creator/creator-fields";
import { TicketField as Field } from "../event-creator/ticketing-fields";
import { ConfirmDestructiveDialog } from "../ui/confirm-destructive-dialog";
import type { SeatMapsCopy } from "./seat-maps-copy";

/** 320px inspector provides every editable attribute without requiring pointer dragging. */
export function SeatTemplateInspector({ editor, t, rowsOpen }: { editor: SeatTemplateEditor; t: SeatMapsCopy; rowsOpen: boolean }) {
  const [rows, setRows] = useState("3");
  const [columns, setColumns] = useState("8");
  const [numbering, setNumbering] = useState<SeatNumbering>("SEQUENTIAL");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const zone = editor.document.zones.find((entry) => entry.id === editor.zoneId);
  const selected = editor.document.seats.filter((seat) => editor.selectedIds.includes(seat.id));
  const seat = selected.length === 1 ? selected[0] : undefined;
  const validRows = Number.isInteger(Number(rows)) && Number(rows) >= 1 && Number(rows) <= 26 && Number.isInteger(Number(columns)) && Number(columns) >= 1 && Number(columns) <= 50 && Number(rows) * Number(columns) <= 500;
  const labelInvalid = seat && (!seat.label.trim() || editor.document.seats.some((entry) => entry.id !== seat.id && entry.zoneId === seat.zoneId && entry.label.trim() === seat.label.trim()));
  return <aside className="flex w-inspector-width shrink-0 flex-col gap-xl border-l border-border bg-surface p-lg" aria-label={t.properties}>
    <h2 className="text-headline-sm">{t.properties}</h2>
    {!zone ? <p className="text-body-sm text-ink-muted">{t.chooseZone}</p> : <>
      <Field id="map-zone-name" label={t.zoneName} error={!zone.name.trim() ? t.required : undefined}><input id="map-zone-name" className={CREATOR_INPUT} value={zone.name} maxLength={120} onChange={(event) => editor.updateZone({ name: event.target.value })} aria-invalid={!zone.name.trim() || undefined} /></Field>
      <Field id="map-zone-type" label={t.type}><select id="map-zone-type" value={zone.type} onChange={(event) => editor.updateZone({ type: event.target.value as "SEATED" | "GA", capacity: event.target.value === "GA" ? null : zone.capacity })} className={CREATOR_INPUT}><option value="SEATED">{t.seated}</option><option value="GA" disabled={zone.seatCount > 0}>{t.ga}</option></select></Field>
      {zone.seatCount > 0 && <p className="-mt-lg text-body-sm text-ink-subtle">{t.typeHint}</p>}
      <fieldset className="flex flex-col gap-md"><legend className="mb-md text-label-md">{t.color}</legend><div className="flex flex-wrap gap-xs">{ZONE_COLORS.map((color, index) => <button type="button" key={color} aria-label={`${t.color} ${index + 1}: ${color}`} aria-pressed={zone.color.toUpperCase() === color} className={cn("flex size-tap-min items-center justify-center rounded-sm border", zone.color.toUpperCase() === color ? "border-2 border-info" : "border-transparent")} onClick={() => editor.updateZone({ color })}><span className="size-7 rounded-sm" style={{ backgroundColor: color }} aria-hidden /></button>)}</div>
        <Field id="map-zone-color" label={t.hex} error={!isHexColor(zone.color) ? t.colorInvalid : undefined}><input id="map-zone-color" value={zone.color} onChange={(event) => editor.updateZone({ color: event.target.value })} className={CREATOR_INPUT} maxLength={7} spellCheck={false} autoComplete="off" aria-invalid={!isHexColor(zone.color) || undefined} aria-describedby={hasLowZoneContrast(zone.color) ? "map-color-warning" : !isHexColor(zone.color) ? "map-zone-color-error" : undefined} /></Field>
        {hasLowZoneContrast(zone.color) && <p id="map-color-warning" className="bg-warning-surface p-md text-body-sm text-warning">{t.colorWarning}</p>}
      </fieldset>
      {zone.type === "GA" ? <Field id="map-zone-capacity" label={t.capacity} error={zone.capacity === null || !Number.isSafeInteger(zone.capacity) || zone.capacity < 1 ? t.required : undefined}><input id="map-zone-capacity" type="number" min={1} step={1} inputMode="numeric" value={zone.capacity ?? ""} onChange={(event) => editor.updateZone({ capacity: event.target.value === "" ? null : Number(event.target.value) })} className={CREATOR_INPUT} /></Field> : <div className="flex items-center justify-between border-y border-border py-md"><span className="text-body-sm text-ink-muted">{t.countSeats}</span><span className="text-price-md tabular-nums">{zone.seatCount}</span></div>}
      {zone.type === "SEATED" && rowsOpen && <form id="seat-rows-form" className="flex flex-col gap-lg border-t border-border pt-lg" noValidate onSubmit={(event) => { event.preventDefault(); if (validRows) editor.addRows(Number(rows), Number(columns), numbering); }}>
        <h3 className="text-label-lg">{t.addRows}</h3><div className="grid grid-cols-2 gap-md"><Field id="map-rows" label={t.rows}><input id="map-rows" type="number" inputMode="numeric" min={1} max={26} step={1} className={CREATOR_INPUT} value={rows} onChange={(event) => setRows(event.target.value)} /></Field><Field id="map-columns" label={t.columns}><input id="map-columns" type="number" inputMode="numeric" min={1} max={50} step={1} className={CREATOR_INPUT} value={columns} onChange={(event) => setColumns(event.target.value)} /></Field></div>
        <Field id="map-numbering" label={t.numbering}><select id="map-numbering" className={CREATOR_INPUT} value={numbering} onChange={(event) => setNumbering(event.target.value as SeatNumbering)}><option value="SEQUENTIAL">{t.sequential}</option><option value="ODD">{t.odd}</option><option value="EVEN">{t.even}</option></select></Field>
        {!validRows && <p id="rows-error" className="text-body-sm text-danger">{t.rowsInvalid}</p>}<Button variant="secondary" size="compact" type="submit" disabled={!validRows} aria-describedby={!validRows ? "rows-error" : undefined}><Plus className="size-5" strokeWidth={1.75} aria-hidden />{t.applyRows}</Button>
      </form>}
      {selected.length > 0 && <section className="flex flex-col gap-lg border-t border-border pt-lg"><h3 className="text-label-lg">{t.selectedSeat}</h3><p className="text-body-sm">{selected.length} {t.selected}</p>{seat && <>
        <Field id="map-seat-label" label={t.seatLabel} error={labelInvalid ? t.labelError : undefined}><input id="map-seat-label" value={seat.label} className={CREATOR_INPUT} maxLength={20} onChange={(event) => editor.updateSeat(seat.id, { label: event.target.value })} aria-invalid={labelInvalid || undefined} /></Field>
        <div className="grid grid-cols-2 gap-md">{(["x", "y"] as const).map((coordinate) => <Field key={coordinate} id={`map-seat-${coordinate}`} label={coordinate === "x" ? t.coordinateX : t.coordinateY}><input id={`map-seat-${coordinate}`} type="number" min={coordinate === "x" ? 24 : 128} step={4} value={seat[coordinate]} onChange={(event) => { const value = Number(event.target.value); if (Number.isFinite(value)) editor.updateSeat(seat.id, { [coordinate]: Math.max(coordinate === "x" ? 24 : 128, value) }); }} className={CREATOR_INPUT} /></Field>)}</div>
      </>}</section>}
      <div className="border-t border-border pt-lg"><Button variant="tertiary" size="compact" className="text-danger" onClick={() => setConfirmDelete(true)}><Trash2 className="size-5" strokeWidth={1.75} aria-hidden />{t.removeZone}</Button></div>
    </>}
    <ConfirmDestructiveDialog isOpen={confirmDelete} onOpenChange={setConfirmDelete} title={t.removeZoneTitle} confirmLabel={t.remove} pendingLabel={t.deleting} keepLabel={t.keep} onConfirm={async () => { editor.removeZone(); setConfirmDelete(false); }}><p>{t.removeZoneHint}</p></ConfirmDestructiveDialog>
  </aside>;
}
