import { API_PATHS } from "@/config/api";
import { API_ERROR_CODES, ApiError } from "@/lib/api/api-error";
import { apiRequest } from "@/lib/api/client";
import type { SpringPageDto } from "@/lib/api/types";
import { SYSTEM_PARAMETER_FIELDS, SYSTEM_PARAMETER_GROUPS, fieldOf } from "@/lib/admin/system-parameters";
import type {
  SystemParameterChangeApiDto,
  SystemParameterChangesInput,
  SystemParameterGroup,
  SystemParameterGroupApiDto,
  SystemParameterGroupMetaDto,
  SystemParameterHistoryEntryDto,
  SystemParameterKey,
  SystemParameterValuesDto,
  SystemParametersOverviewDto,
} from "@/types/admin";

/**
 * System parameters screen behind four services (b0–b3): Identity owns `review`, Catalog owns
 * `finance` and `operations`, Analytics owns `settlement`. There is no overview endpoint, so the
 * screen reads each group and its history, then composes the values, the last update per group
 * and one change log (C6).
 */

const GROUP_CODES: Record<SystemParameterGroup, string> = {
  REVIEW: "review",
  FINANCE: "finance",
  OPERATIONS: "operations",
  SETTLEMENT: "settlement",
};

const KNOWN_KEYS = new Set<string>(SYSTEM_PARAMETER_FIELDS.map((field) => field.key));
/** Rows read per group so the merged log has enough entries for the latest-first screen. */
const HISTORY_PAGE_SIZE = 50;

function groupPath(group: SystemParameterGroup): string {
  return `${API_PATHS.adminSystemParameters}/${GROUP_CODES[group]}`;
}

async function fetchGroup(group: SystemParameterGroup, signal?: AbortSignal): Promise<SystemParameterGroupApiDto> {
  return (await apiRequest<SystemParameterGroupApiDto>(groupPath(group), { signal })).data;
}

async function fetchGroupHistory(group: SystemParameterGroup, signal?: AbortSignal): Promise<SystemParameterChangeApiDto[]> {
  const page = await apiRequest<SpringPageDto<SystemParameterChangeApiDto>>(
    `${groupPath(group)}/history?page=0&size=${HISTORY_PAGE_SIZE}`,
    { signal },
  );
  return page.data.content;
}

function toMeta(dto: SystemParameterGroupApiDto): SystemParameterGroupMetaDto {
  return {
    updated_at: dto.updatedAt,
    updated_by: dto.updatedBy ? { account_id: dto.updatedBy.accountId, name: dto.updatedBy.name } : null,
  };
}

/** Fixed order of the merged screen: every group returns all of its own keys with defaults. */
function toValues(dtos: SystemParameterGroupApiDto[]): SystemParameterValuesDto {
  const values: Partial<Record<SystemParameterKey, number>> = {};
  for (const dto of dtos) {
    for (const [key, value] of Object.entries(dto.values)) {
      if (KNOWN_KEYS.has(key)) values[key as SystemParameterKey] = value;
    }
  }
  const missing = SYSTEM_PARAMETER_FIELDS.map((field) => field.key).filter((key) => values[key] === undefined);
  if (missing.length > 0) {
    throw new ApiError(
      API_ERROR_CODES.invalidResponse,
      `Missing system parameter values: ${missing.join(", ")}`,
      200,
    );
  }
  return values as SystemParameterValuesDto;
}

function toHistoryEntry(entry: SystemParameterChangeApiDto): SystemParameterHistoryEntryDto | null {
  if (!KNOWN_KEYS.has(entry.key)) return null;
  const key = entry.key as SystemParameterKey;
  return {
    id: entry.id,
    group: fieldOf(key).group,
    key,
    previous: entry.previousValue,
    next: entry.newValue,
    occurred_at: entry.occurredAt,
    actor: entry.actor ? { name: entry.actor.name } : null,
  };
}

/**
 * Values, last update per group and the change log of all four groups (C6).
 * @throws ApiError when a group, its history, or a required value is missing
 */
export async function fetchSystemParameterOverview(signal?: AbortSignal): Promise<SystemParametersOverviewDto> {
  const [groupDtos, histories] = await Promise.all([
    Promise.all(SYSTEM_PARAMETER_GROUPS.map((group) => fetchGroup(group, signal))),
    Promise.all(SYSTEM_PARAMETER_GROUPS.map((group) => fetchGroupHistory(group, signal))),
  ]);

  const groups = Object.fromEntries(
    SYSTEM_PARAMETER_GROUPS.map((group, index) => [group, toMeta(groupDtos[index])]),
  ) as Record<SystemParameterGroup, SystemParameterGroupMetaDto>;

  const history = histories
    .flat()
    .map(toHistoryEntry)
    .filter((entry): entry is SystemParameterHistoryEntryDto => entry !== null)
    .sort((left, right) => right.occurred_at.localeCompare(left.occurred_at));

  return { values: toValues(groupDtos), groups, history };
}

/**
 * Saves one group; only the keys sent change and get a history row.
 * @throws ApiError `SYSTEM_PARAMETER_VALUE_OUT_OF_RANGE` / `SYSTEM_PARAMETER_KEY_INVALID` on refusal
 */
export async function saveSystemParameterGroup(input: SystemParameterChangesInput): Promise<void> {
  await apiRequest<SystemParameterGroupApiDto>(groupPath(input.group), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ values: input.values }),
  });
}
