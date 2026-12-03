import { API_PATHS } from "@/config/api";
import { FeeRateValidationError, validateFeeRate, type FeeRateFieldError } from "@/lib/admin/fee-rate";
import { apiRequest } from "@/lib/api/client";
import type { SpringPageDto } from "@/lib/api/types";
import { fetchOrganizations } from "@/services/admin-organization-service";
import type {
  AdminActorDto,
  FeeRateChangesInput,
  FeeRateEventDto,
  FeeRateOrganizationDto,
  FeeRateOverviewDto,
  FeeRateScope,
  FeeRateSettingDto,
  OrganizationRowDto,
} from "@/types/admin";

/**
 * Platform fee rates on Catalog (business rule 2.2): the default rate, and own rates (overrides) per
 * organization or event. Catalog only knows target ids, so organizations come from Identity and
 * events from the Catalog approval queue. Catalog keeps no change log yet, so the history is empty.
 */

const JSON_HEADERS = { "Content-Type": "application/json" };
const PAGE_SIZE = 100;
const PAGE_LIMIT = 20;
/** Catalog requires a reason on every override; the event form has no field for one. */
const EVENT_OVERRIDE_REASON = "Tỷ lệ phí riêng của sự kiện";

interface DefaultFeeRateApiDto {
  defaultFeeRateBp: number;
  updatedBy: string | null;
  updatedAt: string | null;
}

interface FeeRateOverrideApiDto {
  id: string;
  scope: "ORGANIZATION" | "EVENT";
  targetId: string;
  feeRateBp: number;
  reason: string | null;
  effectiveFrom: string | null;
  createdBy: string | null;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string | null;
}

type ApprovalStatus = "PENDING" | "IN_REVIEW" | "APPROVED" | "REJECTED";

interface SubmissionSummaryApiDto {
  eventId: string;
  orgId: string;
  name: { vi: string | null; en: string | null } | null;
}

interface SubmissionFeeApiDto {
  feeRateBp: number | null;
  feeSource: "EVENT_OVERRIDE" | "ORGANIZATION_OVERRIDE" | "PLATFORM_DEFAULT" | null;
  feeLockedAt: string | null;
}

const SOURCE_SCOPE: Record<NonNullable<SubmissionFeeApiDto["feeSource"]>, FeeRateScope> = {
  EVENT_OVERRIDE: "EVENT",
  ORGANIZATION_OVERRIDE: "ORGANIZATION",
  PLATFORM_DEFAULT: "PLATFORM",
};

const actor = (accountId: string | null): AdminActorDto | null =>
  accountId ? { account_id: accountId, name: accountId.slice(0, 8) } : null;

async function readPages<T>(read: (page: number) => Promise<SpringPageDto<T>>): Promise<T[]> {
  const items: T[] = [];
  for (let page = 0; page < PAGE_LIMIT; page += 1) {
    const result = await read(page);
    items.push(...result.content);
    if (page + 1 >= result.totalPages) break;
  }
  return items;
}

function toSetting(dto: FeeRateOverrideApiDto): FeeRateSettingDto {
  return {
    rate_bp: dto.feeRateBp,
    note: dto.reason,
    effective_at: dto.effectiveFrom ?? dto.updatedAt ?? dto.createdAt,
    updated_by: actor(dto.updatedBy ?? dto.createdBy),
  };
}

async function readOverrides(signal?: AbortSignal): Promise<FeeRateOverrideApiDto[]> {
  return readPages((page) =>
    apiRequest<SpringPageDto<FeeRateOverrideApiDto>>(
      `${API_PATHS.adminFeeRates}/overrides?page=${page}&size=${PAGE_SIZE}`,
      { signal },
    ).then((response) => response.data),
  );
}

async function readOrganizations(signal?: AbortSignal): Promise<OrganizationRowDto[]> {
  const pages = await Promise.all(
    (["ACTIVE", "SUSPENDED"] as const).map(async (status) => {
      const rows: OrganizationRowDto[] = [];
      for (let page = 1; page <= PAGE_LIMIT; page += 1) {
        const result = await fetchOrganizations({ status, page, pageSize: PAGE_SIZE }, signal);
        rows.push(...result.items);
        if (page * PAGE_SIZE >= result.total) break;
      }
      return rows;
    }),
  );
  return pages.flat();
}

/** Every event in the approval queue; approved ones also carry the rate frozen at approval. */
async function readEvents(signal?: AbortSignal): Promise<{ summary: SubmissionSummaryApiDto; approved: boolean }[]> {
  const statuses: ApprovalStatus[] = ["PENDING", "IN_REVIEW", "APPROVED", "REJECTED"];
  const lists = await Promise.all(
    statuses.map(async (status) => {
      const summaries = await readPages((page) =>
        apiRequest<SpringPageDto<SubmissionSummaryApiDto>>(
          `${API_PATHS.adminEventSubmissions}?status=${status}&page=${page}&size=${PAGE_SIZE}`,
          { signal },
        ).then((response) => response.data),
      );
      return summaries.map((summary) => ({ summary, approved: status === "APPROVED" }));
    }),
  );
  return lists.flat();
}

async function readLockedFee(eventId: string, signal?: AbortSignal): Promise<SubmissionFeeApiDto | null> {
  try {
    return (await apiRequest<SubmissionFeeApiDto>(`${API_PATHS.adminEventSubmissions}/${encodeURIComponent(eventId)}`, { signal })).data;
  } catch (error) {
    if (signal?.aborted) throw error;
    return null;
  }
}

/**
 * Everything the fee rate screen shows (TASK 18).
 * @throws ApiError when Catalog or Identity fails
 */
export async function fetchFeeRateOverview(signal?: AbortSignal): Promise<FeeRateOverviewDto> {
  const [platform, overrides, organizations, events] = await Promise.all([
    apiRequest<DefaultFeeRateApiDto>(`${API_PATHS.adminFeeRates}/default`, { signal }),
    readOverrides(signal),
    readOrganizations(signal),
    readEvents(signal),
  ]);
  const ownRate = (scope: "ORGANIZATION" | "EVENT", targetId: string) => {
    const found = overrides.find((override) => override.scope === scope && override.targetId === targetId);
    return found ? toSetting(found) : null;
  };
  const names = new Map(organizations.map((organization) => [organization.id, organization.display_name || organization.legal_name]));
  const locked = new Map(
    await Promise.all(
      events.filter((event) => event.approved).map(async ({ summary }) => [summary.eventId, await readLockedFee(summary.eventId, signal)] as const),
    ),
  );

  const organizationRows: FeeRateOrganizationDto[] = organizations.map((organization) => ({
    id: organization.id,
    legal_name: organization.legal_name,
    display_name: organization.display_name,
    override: ownRate("ORGANIZATION", organization.id),
  }));
  const eventRows: FeeRateEventDto[] = events.map(({ summary }) => {
    const fee = locked.get(summary.eventId) ?? null;
    return {
      id: summary.eventId,
      name: summary.name?.vi ?? summary.name?.en ?? summary.eventId,
      organization_id: summary.orgId,
      organization_name: names.get(summary.orgId) ?? summary.orgId,
      override: ownRate("EVENT", summary.eventId),
      locked:
        fee?.feeLockedAt && fee.feeRateBp !== null
          ? { rate_bp: fee.feeRateBp, source: SOURCE_SCOPE[fee.feeSource ?? "PLATFORM_DEFAULT"], locked_at: fee.feeLockedAt }
          : null,
    };
  });
  return {
    platform: {
      rate_bp: platform.data.defaultFeeRateBp,
      note: null,
      effective_at: platform.data.updatedAt ?? new Date(0).toISOString(),
      updated_by: actor(platform.data.updatedBy),
    },
    organizations: organizationRows,
    events: eventRows,
    history: [],
  };
}

/** Creates, changes or removes the own rate of one organization or event. */
async function saveOverride(
  existing: FeeRateOverrideApiDto | undefined,
  scope: "ORGANIZATION" | "EVENT",
  targetId: string,
  rateBp: number | null,
  reason: string,
): Promise<void> {
  if (rateBp === null) {
    if (existing) await apiRequest<null>(`${API_PATHS.adminFeeRates}/overrides/${encodeURIComponent(existing.id)}`, { method: "DELETE" });
    return;
  }
  const body = JSON.stringify(existing ? { feeRateBp: rateBp, reason } : { scope, targetId, feeRateBp: rateBp, reason });
  await apiRequest<FeeRateOverrideApiDto>(
    existing ? `${API_PATHS.adminFeeRates}/overrides/${encodeURIComponent(existing.id)}` : `${API_PATHS.adminFeeRates}/overrides`,
    { method: existing ? "PUT" : "POST", headers: JSON_HEADERS, body },
  );
}

/**
 * Saves every pending change, checked first so nothing is sent when one value is wrong. Catalog has
 * no batch endpoint, so the changes are sent one after another and the screen is reloaded after.
 * @throws FeeRateValidationError with the field errors; ApiError when Catalog refuses a change
 */
export async function saveFeeRates(changes: FeeRateChangesInput): Promise<FeeRateOverviewDto> {
  const errors: Record<string, FeeRateFieldError> = {};
  if (changes.platform_bp !== null) {
    const error = validateFeeRate(changes.platform_bp);
    if (error) errors.platform = error;
  }
  for (const change of changes.organizations) {
    if (change.rate_bp === null) continue;
    const error = validateFeeRate(change.rate_bp) ?? (change.note?.trim() ? null : "noteRequired");
    if (error) errors[`org:${change.id}`] = error;
  }
  for (const change of changes.events) {
    if (change.rate_bp === null) continue;
    const error = validateFeeRate(change.rate_bp);
    if (error) errors[`event:${change.id}`] = error;
  }
  if (Object.keys(errors).length > 0) throw new FeeRateValidationError(errors);

  if (changes.platform_bp !== null) {
    await apiRequest<DefaultFeeRateApiDto>(`${API_PATHS.adminFeeRates}/default`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ defaultFeeRateBp: changes.platform_bp }),
    });
  }
  const overrides = await readOverrides();
  const find = (scope: "ORGANIZATION" | "EVENT", id: string) =>
    overrides.find((override) => override.scope === scope && override.targetId === id);
  for (const change of changes.organizations) {
    await saveOverride(find("ORGANIZATION", change.id), "ORGANIZATION", change.id, change.rate_bp, change.note?.trim() ?? "");
  }
  for (const change of changes.events) {
    await saveOverride(find("EVENT", change.id), "EVENT", change.id, change.rate_bp, EVENT_OVERRIDE_REASON);
  }
  return fetchFeeRateOverview();
}
