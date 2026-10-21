import type { DraftZone } from "@/lib/organization/event-ticketing";

export interface OrgSeatTemplate { id: string; name: string; zones: DraftZone[] }

/** Catalog-shaped template snapshots; seatCount is derived from the template's seats read model. */
export const ORG_SEAT_TEMPLATES: OrgSeatTemplate[] = [
  { id: "template-theatre-600", name: "Nhà hát · 600 chỗ", zones: [
    { id: "theatre-front", name: "Khán đài trước", color: "var(--color-zone-preset-1)", type: "SEATED", capacity: null, seatCount: 200 },
    { id: "theatre-rear", name: "Khán đài sau", color: "var(--color-zone-preset-2)", type: "SEATED", capacity: null, seatCount: 400 },
  ] },
  { id: "template-mixed-1000", name: "Sân khấu kết hợp · 1.000 chỗ", zones: [
    { id: "mixed-seated", name: "Khán đài có ghế", color: "var(--color-zone-preset-1)", type: "SEATED", capacity: null, seatCount: 200 },
    { id: "mixed-ga", name: "Sân trước không đánh số", color: "var(--color-zone-preset-2)", type: "GA", capacity: 800, seatCount: 0 },
  ] },
];
