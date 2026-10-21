import { z } from "zod";
import { IS_MOCK_API } from "@/config/api";
import type { ApiResponse } from "@/lib/api/types";
import { normalizeSeatTemplate, orgSeatTemplateSchema } from "@/lib/organization/seat-template";
import { ORG_SEAT_TEMPLATES, type OrgSeatTemplate } from "@/mocks/org-seat-templates.mock";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";

const templatesSchema = z.array(orgSeatTemplateSchema);
const key = (organizationId: string) => `tickeasy-seat-templates:${organizationId}`;

/** Browser-local template adapter until the organization template Gateway contract is available. */
export async function loadOrgSeatTemplates(organizationId: string): Promise<ApiResponse<OrgSeatTemplate[]>> {
  return withMockLatency(() => {
    if (!IS_MOCK_API) throw new Error("ORG_SEAT_TEMPLATES_API_UNAVAILABLE");
    const scenario = readMockCookie("tickeasy_mock_seat_templates");
    if (scenario === "error") throw new Error("ORG_SEAT_TEMPLATES_LOAD_FAILED");
    const saved = localStorage.getItem(key(organizationId));
    const local = saved ? templatesSchema.parse(JSON.parse(saved)) : [];
    const merged = new Map((scenario === "empty" ? [] : structuredClone(ORG_SEAT_TEMPLATES)).map((template) => [template.id, template]));
    local.forEach((template) => merged.set(template.id, template));
    return { data: [...merged.values()].map(normalizeSeatTemplate), meta: {} };
  });
}

/** Persist a new template for this organization; failures remain visible to the editor. */
export async function saveOrgSeatTemplate(organizationId: string, template: OrgSeatTemplate): Promise<ApiResponse<OrgSeatTemplate>> {
  if (!IS_MOCK_API) throw new Error("ORG_SEAT_TEMPLATES_API_UNAVAILABLE");
  return withMockLatency(() => {
    if (readMockCookie("tickeasy_mock_seat_templates") === "save-error") throw new Error("ORG_SEAT_TEMPLATES_SAVE_FAILED");
    const saved = localStorage.getItem(key(organizationId));
    const local = saved ? templatesSchema.parse(JSON.parse(saved)) : [];
    const original = local.find((item) => item.id === template.id) ?? ORG_SEAT_TEMPLATES.find((item) => item.id === template.id);
    if (original?.isLocked) throw new Error("ORG_SEAT_TEMPLATE_LOCKED");
    const normalized = normalizeSeatTemplate(template);
    localStorage.setItem(key(organizationId), JSON.stringify(templatesSchema.parse([...local.filter((item) => item.id !== template.id), normalized])));
    return { data: normalized, meta: {} };
  });
}
