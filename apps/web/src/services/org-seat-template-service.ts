import { z } from "zod";
import { IS_MOCK_API } from "@/config/api";
import type { ApiResponse } from "@/lib/api/types";
import { draftZoneSchema } from "@/lib/organization/event-ticketing";
import { ORG_SEAT_TEMPLATES, type OrgSeatTemplate } from "@/mocks/org-seat-templates.mock";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";

const templatesSchema = z.array(z.object({ id: z.string(), name: z.string(), zones: z.array(draftZoneSchema) }));
const key = (organizationId: string) => `tickeasy-seat-templates:${organizationId}`;

/** Browser-local template adapter until the organization template Gateway contract is available. */
export async function loadOrgSeatTemplates(organizationId: string): Promise<ApiResponse<OrgSeatTemplate[]>> {
  return withMockLatency(() => {
    if (!IS_MOCK_API) throw new Error("ORG_SEAT_TEMPLATES_API_UNAVAILABLE");
    const scenario = readMockCookie("tickeasy_mock_seat_templates");
    if (scenario === "error") throw new Error("ORG_SEAT_TEMPLATES_LOAD_FAILED");
    const saved = localStorage.getItem(key(organizationId));
    const local = saved ? templatesSchema.parse(JSON.parse(saved)) : [];
    return { data: [...(scenario === "empty" ? [] : structuredClone(ORG_SEAT_TEMPLATES)), ...local], meta: {} };
  });
}

/** Persist a new template for this organization; failures remain visible to the editor. */
export async function saveOrgSeatTemplate(organizationId: string, template: OrgSeatTemplate): Promise<ApiResponse<OrgSeatTemplate>> {
  if (!IS_MOCK_API) throw new Error("ORG_SEAT_TEMPLATES_API_UNAVAILABLE");
  const saved = localStorage.getItem(key(organizationId));
  const local = saved ? templatesSchema.parse(JSON.parse(saved)) : [];
  localStorage.setItem(key(organizationId), JSON.stringify(templatesSchema.parse([...local, template])));
  return { data: template, meta: {} };
}
