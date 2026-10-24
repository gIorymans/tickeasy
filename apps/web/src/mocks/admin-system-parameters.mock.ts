import type { ApiResponse } from "@/lib/api/types";
import { fieldsOfGroup, SystemParameterValidationError, validateSystemParameterGroup } from "@/lib/admin/system-parameters";
import type { SystemParameterChangesInput, SystemParametersOverviewDto } from "@/types/admin";
import { MOCK_CURRENT_ADMIN } from "./admin-review.mock";
import { withMockLatency } from "./mock-utils";
import { assertMockSession } from "./session.mock";
import { getSystemParameterGroups, getSystemParameterValues, listSystemParameterHistory, setSystemParameters } from "./system-parameters-store.mock";

function overview(): SystemParametersOverviewDto {
  return { values: getSystemParameterValues(), groups: getSystemParameterGroups(), history: listSystemParameterHistory() };
}

/** Mock of `GET /api/v1/admin/system-parameters/overview` (TASK 19). */
export function mockGetSystemParameterOverview(signal?: AbortSignal): Promise<ApiResponse<SystemParametersOverviewDto>> {
  assertMockSession();
  return withMockLatency(() => ({ data: overview(), meta: {} }), signal);
}

/**
 * Mock of `PUT /api/v1/admin/system-parameters/{group}` (TASK 19.3): the whole group is checked,
 * then saved. New values apply from now on; applications and settlements already created keep
 * the deadlines they were given.
 */
export function mockSaveSystemParameters(changes: SystemParameterChangesInput): Promise<ApiResponse<SystemParametersOverviewDto>> {
  assertMockSession();
  return withMockLatency(
    () => {
      const merged = { ...getSystemParameterValues(), ...changes.values };
      const groupOnly = Object.fromEntries(fieldsOfGroup(changes.group).map((field) => [field.key, merged[field.key]]));
      const errors = validateSystemParameterGroup(changes.group, groupOnly);
      if (Object.keys(errors).length > 0) throw new SystemParameterValidationError(errors);
      setSystemParameters(changes.group, groupOnly, MOCK_CURRENT_ADMIN);
      return { data: overview(), meta: {} };
    },
    undefined,
    600,
  );
}
