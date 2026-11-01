import { z } from "zod";
import { API_PATHS, isMockApiDomain } from "@/config/api";
import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import type { ApiResponse } from "@/lib/api/types";
import { normalizeSeatTemplate, orgSeatTemplateSchema, SEAT_PITCH, type TemplateSeat } from "@/lib/organization/seat-template";
import { ORG_SEAT_TEMPLATES, type OrgSeatTemplate } from "@/mocks/org-seat-templates.mock";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";

const templatesSchema = z.array(orgSeatTemplateSchema);
const key = (organizationId: string) => `tickeasy-seat-templates:${organizationId}`;

/** True while seat-map templates are simulated in this browser, with no request to the gateway. */
export const IS_SEAT_TEMPLATES_MOCKED = isMockApiDomain("seat-maps");

/** Gateway payload of `SeatMapResponse`; seats created before layouts were stored have no position. */
interface SeatMapDto {
  id: string;
  name: string;
  locked: boolean;
  usedByEventCount: number;
  zones: { id: string; name: string; color: string; type: "SEATED" | "GA"; capacity: number | null }[];
  seats: { id: string; zoneId: string; row: string; col: number; label: string; x: number | null; y: number | null }[];
}

/** Places seats without a stored position in rows under their zone, the way the editor adds them. */
function toSeats(dto: SeatMapDto): TemplateSeat[] {
  let zoneY = 128;
  return dto.zones.flatMap((zone) => {
    const seats = dto.seats.filter((seat) => seat.zoneId === zone.id);
    const rows = [...new Set(seats.map((seat) => seat.row))];
    const placed = seats.map((seat) => ({
      id: seat.id, zoneId: seat.zoneId, row: seat.row, col: seat.col, label: seat.label,
      x: seat.x ?? 48 + (seat.col - 1) * SEAT_PITCH,
      y: seat.y ?? zoneY + rows.indexOf(seat.row) * SEAT_PITCH,
    }));
    zoneY += rows.length * SEAT_PITCH + 96;
    return placed;
  });
}

function toTemplate(dto: SeatMapDto): OrgSeatTemplate {
  return {
    id: dto.id, name: dto.name, isLocked: dto.locked, usedByEventCount: dto.usedByEventCount,
    seats: toSeats(dto),
    zones: dto.zones.map((zone) => ({ ...zone, capacity: zone.capacity ?? null, seatCount: dto.seats.filter((seat) => seat.zoneId === zone.id).length })),
  };
}

function toRequestBody(template: OrgSeatTemplate): string {
  return JSON.stringify({
    name: template.name,
    zones: template.zones.map((zone) => ({ id: zone.id, name: zone.name, color: zone.color, type: zone.type, capacity: zone.type === "GA" ? zone.capacity : null })),
    seats: (template.seats ?? []).map((seat) => ({ zoneId: seat.zoneId, row: seat.row, col: seat.col, label: seat.label, x: Math.round(seat.x), y: Math.round(seat.y) })),
  });
}

function readMockTemplates(organizationId: string): OrgSeatTemplate[] {
  const scenario = readMockCookie("tickeasy_mock_seat_templates");
  if (scenario === "error") throw new Error("ORG_SEAT_TEMPLATES_LOAD_FAILED");
  const saved = localStorage.getItem(key(organizationId));
  const local = saved ? templatesSchema.parse(JSON.parse(saved)) : [];
  const merged = new Map((scenario === "empty" ? [] : structuredClone(ORG_SEAT_TEMPLATES)).map((template) => [template.id, template]));
  local.forEach((template) => merged.set(template.id, template));
  return [...merged.values()].map(normalizeSeatTemplate);
}

function saveMockTemplate(organizationId: string, template: OrgSeatTemplate): Promise<ApiResponse<OrgSeatTemplate>> {
  return withMockLatency(() => {
    if (readMockCookie("tickeasy_mock_seat_templates") === "save-error") throw new Error("ORG_SEAT_TEMPLATES_SAVE_FAILED");
    const saved = localStorage.getItem(key(organizationId));
    const local = saved ? templatesSchema.parse(JSON.parse(saved)) : [];
    const original = local.find((item) => item.id === template.id) ?? ORG_SEAT_TEMPLATES.find((item) => item.id === template.id);
    if (original?.isLocked) throw new Error("ORG_SEAT_TEMPLATE_LOCKED");
    const normalized = normalizeSeatTemplate({ ...template, id: template.id || crypto.randomUUID() });
    localStorage.setItem(key(organizationId), JSON.stringify(templatesSchema.parse([...local.filter((item) => item.id !== normalized.id), normalized])));
    return { data: normalized, meta: {} };
  });
}

/**
 * Lists the seat-map templates of the current organization.
 * @param organizationId used by the browser-local mock; the gateway takes it from the access token
 * @throws ApiError when the request fails
 */
export async function loadOrgSeatTemplates(organizationId: string): Promise<ApiResponse<OrgSeatTemplate[]>> {
  if (IS_SEAT_TEMPLATES_MOCKED) return withMockLatency(() => ({ data: readMockTemplates(organizationId), meta: {} }));
  const response = await apiRequest<SeatMapDto[]>(API_PATHS.orgSeatMaps);
  return { data: response.data.map(toTemplate), meta: {} };
}

/**
 * Reads one seat-map template of the current organization.
 * @returns null data when no such template exists for this organization
 * @throws ApiError when the request fails for another reason
 */
export async function loadOrgSeatTemplate(organizationId: string, templateId: string): Promise<ApiResponse<OrgSeatTemplate | null>> {
  if (IS_SEAT_TEMPLATES_MOCKED) return withMockLatency(() => ({ data: readMockTemplates(organizationId).find((template) => template.id === templateId) ?? null, meta: {} }));
  try {
    const response = await apiRequest<SeatMapDto>(`${API_PATHS.orgSeatMaps}/${encodeURIComponent(templateId)}`);
    return { data: toTemplate(response.data), meta: {} };
  } catch (error) {
    if (error instanceof ApiError && (error.code === API_ERROR_CODES.seatMapNotFound || error.code === API_ERROR_CODES.seatMapIdInvalid)) return { data: null, meta: {} };
    throw error;
  }
}

/**
 * Creates the template when it has no id yet, otherwise replaces it.
 * @returns the saved template with its final id
 * @throws ApiError `CATALOG_SEAT_MAP_LOCKED` when an event selected the template meanwhile; failures remain visible to the editor
 */
export async function saveOrgSeatTemplate(organizationId: string, template: OrgSeatTemplate): Promise<ApiResponse<OrgSeatTemplate>> {
  if (IS_SEAT_TEMPLATES_MOCKED) return saveMockTemplate(organizationId, template);
  const response = await apiRequest<SeatMapDto>(template.id ? `${API_PATHS.orgSeatMaps}/${encodeURIComponent(template.id)}` : API_PATHS.orgSeatMaps, {
    method: template.id ? "PUT" : "POST",
    headers: { "Content-Type": "application/json" },
    body: toRequestBody(template),
  });
  return { data: toTemplate(response.data), meta: {} };
}

/**
 * Creates an independent, unlocked copy of a template under the name in `copy`.
 * @returns the copy with its final id
 * @throws ApiError when the source template is gone or the name is rejected
 */
export async function duplicateOrgSeatTemplate(organizationId: string, sourceId: string, copy: OrgSeatTemplate): Promise<ApiResponse<OrgSeatTemplate>> {
  if (IS_SEAT_TEMPLATES_MOCKED) return saveMockTemplate(organizationId, copy);
  const response = await apiRequest<SeatMapDto>(`${API_PATHS.orgSeatMaps}/${encodeURIComponent(sourceId)}/duplicates`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: copy.name }),
  });
  return { data: toTemplate(response.data), meta: {} };
}
