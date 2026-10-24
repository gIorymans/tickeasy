import type {
  AdminActorDto,
  FeeRateHistoryEntryDto,
  FeeRateScope,
  FeeRateSettingDto,
  LockedFeeRateDto,
} from "@/types/admin";

/**
 * Shared store of platform fee rates (business rule 2.2): the platform rate, own rates per
 * organization and per event, and the rate frozen at each event's first approval. It imports no
 * other mock, so the organizations, event review and fee rate mocks can all read it.
 */

const NOW_MS = Date.now();
const DAY_MS = 24 * 3_600_000;
const daysAgo = (days: number) => new Date(NOW_MS - days * DAY_MS).toISOString();

const THAO: AdminActorDto = { account_id: "2c8e4b17-9f3a-4d6e-b1c5-7a0d3e9f6b42", name: "Lê Hoàng Phương Thảo" };
const HUY: AdminActorDto = { account_id: "a41d7e93-5c2b-4f8a-9e16-3b7c0d5f2a84", name: "Trương Quốc Huy" };

let platformRate: FeeRateSettingDto = { rate_bp: 500, note: null, effective_at: daysAgo(400), updated_by: HUY };

const organizationRates = new Map<string, FeeRateSettingDto>([
  [
    "org-001",
    { rate_bp: 450, note: "Hợp đồng khung 2026: cam kết tối thiểu 12 sự kiện mỗi năm.", effective_at: daysAgo(120), updated_by: THAO },
  ],
  ["org-003", { rate_bp: 400, note: "Thỏa thuận đối tác chiến lược, ký ngày 01/03/2026.", effective_at: daysAgo(230), updated_by: HUY }],
  ["org-011", { rate_bp: 550, note: "Phụ phí rủi ro sau sự kiện hủy đột xuất tháng 9/2026.", effective_at: daysAgo(15), updated_by: HUY }],
]);

const eventRates = new Map<string, FeeRateSettingDto>([
  [
    "6712a101b2c3d4e5f6000001",
    { rate_bp: 350, note: null, effective_at: daysAgo(3), updated_by: THAO },
  ],
]);

const lockedRates = new Map<string, LockedFeeRateDto>();

const history: FeeRateHistoryEntryDto[] = [
  { id: "fee-h-1", scope: "PLATFORM", target_name: null, previous_bp: 600, new_bp: 500, note: null, occurred_at: daysAgo(400), actor: HUY },
  { id: "fee-h-2", scope: "ORGANIZATION", target_name: "org-003", previous_bp: null, new_bp: 400, note: "Thỏa thuận đối tác chiến lược, ký ngày 01/03/2026.", occurred_at: daysAgo(230), actor: HUY },
  { id: "fee-h-3", scope: "ORGANIZATION", target_name: "org-001", previous_bp: null, new_bp: 450, note: "Hợp đồng khung 2026: cam kết tối thiểu 12 sự kiện mỗi năm.", occurred_at: daysAgo(120), actor: THAO },
  { id: "fee-h-4", scope: "ORGANIZATION", target_name: "org-011", previous_bp: null, new_bp: 550, note: "Phụ phí rủi ro sau sự kiện hủy đột xuất tháng 9/2026.", occurred_at: daysAgo(15), actor: HUY },
  { id: "fee-h-5", scope: "EVENT", target_name: "6712a101b2c3d4e5f6000001", previous_bp: null, new_bp: 350, note: null, occurred_at: daysAgo(3), actor: THAO },
];

export function getPlatformFeeRate(): FeeRateSettingDto {
  return { ...platformRate };
}

export function getOrganizationFeeRate(organizationId: string): FeeRateSettingDto | null {
  const rate = organizationRates.get(organizationId);
  return rate ? { ...rate } : null;
}

export function getEventFeeRate(eventId: string): FeeRateSettingDto | null {
  const rate = eventRates.get(eventId);
  return rate ? { ...rate } : null;
}

export function getLockedFeeRate(eventId: string): LockedFeeRateDto | null {
  const rate = lockedRates.get(eventId);
  return rate ? { ...rate } : null;
}

/** The rate an event would get if approved now: its own, else its organization's, else the platform's. */
export function resolveFeeRate(eventId: string, organizationId: string): { rate_bp: number; source: FeeRateScope } {
  const own = eventRates.get(eventId);
  if (own) return { rate_bp: own.rate_bp, source: "EVENT" };
  const organization = organizationRates.get(organizationId);
  if (organization) return { rate_bp: organization.rate_bp, source: "ORGANIZATION" };
  return { rate_bp: platformRate.rate_bp, source: "PLATFORM" };
}

/**
 * Freezes the event's rate at its first approval; later calls keep the first value.
 * @param lockedAt approval time
 */
export function lockFeeRate(eventId: string, organizationId: string, lockedAt: string): LockedFeeRateDto {
  const existing = lockedRates.get(eventId);
  if (existing) return { ...existing };
  const locked = { ...resolveFeeRate(eventId, organizationId), locked_at: lockedAt };
  lockedRates.set(eventId, locked);
  return { ...locked };
}

/**
 * Applies one change and records it in the history.
 * @param targetId organization or event id; ignored for the platform rate
 * @param rateBp new rate, or null to remove an own rate (not allowed for the platform)
 */
export function setFeeRate(
  scope: FeeRateScope,
  targetId: string | null,
  rateBp: number | null,
  note: string | null,
  actor: AdminActorDto,
): void {
  const effectiveAt = new Date().toISOString();
  let previous: number | null;
  if (scope === "PLATFORM") {
    if (rateBp === null) throw new Error("Mức chung không được để trống.");
    previous = platformRate.rate_bp;
    platformRate = { rate_bp: rateBp, note: null, effective_at: effectiveAt, updated_by: actor };
  } else {
    const map = scope === "ORGANIZATION" ? organizationRates : eventRates;
    if (!targetId) throw new Error("Thiếu đối tượng của tỷ lệ phí.");
    previous = map.get(targetId)?.rate_bp ?? null;
    if (rateBp === null) map.delete(targetId);
    else map.set(targetId, { rate_bp: rateBp, note, effective_at: effectiveAt, updated_by: actor });
  }
  history.unshift({
    id: `fee-h-${Date.now()}-${history.length}`,
    scope,
    target_name: targetId,
    previous_bp: previous,
    new_bp: rateBp,
    note,
    occurred_at: effectiveAt,
    actor,
  });
}

/** Every change, newest first; `target_name` holds the organization or event id. */
export function listFeeRateHistory(): FeeRateHistoryEntryDto[] {
  return history.map((entry) => ({ ...entry }));
}
