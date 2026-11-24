"use client";

import { useCallback, useEffect, useState } from "react";
import { createSeatRows, getTemplateLayout, recountSeats, validateSeatTemplate, ZONE_COLORS, type SeatNumbering, type ZoneOrigins, type SeatTemplateDocument, type TemplateSeat } from "@/lib/organization/seat-template";
import type { DraftZone } from "@/lib/organization/event-ticketing";

/** Document history and mutations are separate from canvas rendering and form controls. */
export function useSeatTemplateEditor(initial: SeatTemplateDocument, canEdit: boolean) {
  const [history, setHistory] = useState({ past: [] as SeatTemplateDocument[], present: initial, future: [] as SeatTemplateDocument[] });
  const [zoneId, setZoneId] = useState<string | null>(initial.zones[0]?.id ?? null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [multiSelect, setMultiSelect] = useState(false);
  const [buyerView, setBuyerView] = useState(false);
  const [origins, setOrigins] = useState<ZoneOrigins>({});
  const [removeZoneId, setRemoveZoneId] = useState<string | null>(null);
  const [savedDocument, setSavedDocument] = useState(initial);
  const document = history.present;
  const editable = canEdit && !document.isLocked && !buyerView;
  const change = useCallback((mutate: (current: SeatTemplateDocument) => SeatTemplateDocument) => {
    if (!editable) return;
    setHistory((current) => ({ past: [...current.past.slice(-49), current.present], present: recountSeats(mutate(current.present)), future: [] }));
  }, [editable]);
  const undo = useCallback(() => {
    if (!editable) return;
    setHistory((current) => { const previous = current.past.at(-1); return previous ? { past: current.past.slice(0, -1), present: previous, future: [current.present, ...current.future] } : current; });
    setSelectedIds([]);
  }, [editable]);
  const redo = useCallback(() => {
    if (!editable) return;
    setHistory((current) => { const next = current.future[0]; return next ? { past: [...current.past, current.present], present: next, future: current.future.slice(1) } : current; });
    setSelectedIds([]);
  }, [editable]);
  const chooseZone = (id: string) => { setZoneId(id); setSelectedIds([]); };
  const chooseSeat = (seat: TemplateSeat, extend = false) => {
    if (!editable) return;
    setZoneId(seat.zoneId);
    setSelectedIds((current) => multiSelect || extend ? current.includes(seat.id) ? current.filter((id) => id !== seat.id) : [...current, seat.id] : current.length === 1 && current[0] === seat.id ? [] : [seat.id]);
  };
  const updateZone = (patch: Partial<DraftZone>) => change((current) => ({ ...current, zones: current.zones.map((zone) => zone.id === zoneId ? { ...zone, ...patch } : zone) }));
  const updateSeat = (id: string, patch: Partial<TemplateSeat>) => change((current) => ({ ...current, seats: current.seats.map((seat) => seat.id === id ? { ...seat, ...patch } : seat) }));
  const removeSeats = useCallback(() => { change((current) => ({ ...current, seats: current.seats.filter((seat) => !selectedIds.includes(seat.id)) })); setSelectedIds([]); }, [change, selectedIds]);
  const moveSeats = useCallback((dx: number, dy: number) => change((current) => ({ ...current, seats: current.seats.map((seat) => selectedIds.includes(seat.id) ? { ...seat, x: Math.max(24, seat.x + dx), y: Math.max(128, seat.y + dy) } : seat) })), [change, selectedIds]);
  const addZone = (name: string) => {
    const id = crypto.randomUUID();
    change((current) => ({ ...current, zones: [...current.zones, { id, name: `${name} ${current.zones.length + 1}`, type: "SEATED", color: ZONE_COLORS[current.zones.length % ZONE_COLORS.length], seatCount: 0, capacity: null }] }));
    setZoneId(id); setSelectedIds([]);
  };
  const addRows = (rows: number, columns: number, numbering: SeatNumbering) => {
    if (!zoneId) return;
    change((current) => {
      const existing = current.seats.filter((seat) => seat.zoneId === zoneId);
      const layout = getTemplateLayout(current, origins);
      const zone = layout.zones.find((entry) => entry.id === zoneId);
      const yOffset = existing.length ? Math.max(...existing.map((seat) => seat.y)) + 36 : (zone?.y ?? 88) + 40;
      const xOffset = existing.length ? Math.min(...existing.map((seat) => seat.x)) : (zone?.x ?? 32) + 16;
      const rowOffset = Math.max(0, ...existing.map((seat) => [...seat.row].reduce((value, character) => value * 26 + character.charCodeAt(0) - 64, 0)));
      const followingZones = new Set(getTemplateLayout(current).zones.filter((entry) => entry.id !== zoneId && entry.y > (zone?.y ?? 0) && zone !== undefined && entry.x < zone.x + zone.width && entry.x + entry.width > zone.x).map((entry) => entry.id));
      const shifted = current.seats.map((seat) => followingZones.has(seat.zoneId) ? { ...seat, y: seat.y + rows * 36 } : seat);
      return { ...current, seats: [...shifted, ...createSeatRows(zoneId, rows, columns, numbering, rowOffset, yOffset, xOffset).map((seat) => ({ ...seat, id: crypto.randomUUID() }))] };
    });
  };
  const removeZone = (id = zoneId) => { change((current) => ({ ...current, zones: current.zones.filter((zone) => zone.id !== id), seats: current.seats.filter((seat) => seat.zoneId !== id) })); if (id === zoneId) setZoneId(null); setSelectedIds([]); };
  const clearSeats = () => { if (!zoneId) return; change((current) => ({ ...current, seats: current.seats.filter((seat) => seat.zoneId !== zoneId) })); setSelectedIds([]); };
  /** Moves a whole zone; callers commit once per drag so undo restores the previous position in one step. */
  const moveZone = (id: string, dx: number, dy: number) => {
    const own = document.seats.filter((seat) => seat.zoneId === id);
    if (!own.length) {
      const base = getTemplateLayout(document, origins).zones.find((zone) => zone.id === id);
      if (base && editable) setOrigins((previous) => ({ ...previous, [id]: { x: Math.max(8, base.x + dx), y: Math.max(88, base.y + dy) } }));
      return;
    }
    const mx = Math.max(dx, 24 - Math.min(...own.map((seat) => seat.x)));
    const my = Math.max(dy, 128 - Math.min(...own.map((seat) => seat.y)));
    change((current) => ({ ...current, seats: current.seats.map((seat) => seat.zoneId === id ? { ...seat, x: seat.x + mx, y: seat.y + my } : seat) }));
  };
  const dirty = JSON.stringify(savedDocument) !== JSON.stringify(document);
  useEffect(() => {
    if (!editable) return;
    const handleHistory = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof Element && target.closest("input,select,textarea,[contenteditable=true],[role=dialog],[role=alertdialog]")) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); }
    };
    window.addEventListener("keydown", handleHistory);
    return () => window.removeEventListener("keydown", handleHistory);
  }, [editable, undo, redo]);
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty]);
  return { document, editable, dirty, valid: validateSeatTemplate(document), zoneId, selectedIds, multiSelect, setMultiSelect, buyerView, setBuyerView, canUndo: history.past.length > 0, canRedo: history.future.length > 0, undo, redo, change, chooseZone, chooseSeat, updateZone, updateSeat, removeSeats, moveSeats, addZone, addRows, removeZone, clearSeats, moveZone, removeZoneId, setRemoveZoneId, origins, markSaved: () => setSavedDocument(document) };
}
export type SeatTemplateEditor = ReturnType<typeof useSeatTemplateEditor>;
