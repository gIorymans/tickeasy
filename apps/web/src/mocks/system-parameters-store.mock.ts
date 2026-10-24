import type {
  AdminActorDto,
  SystemParameterGroup,
  SystemParameterGroupMetaDto,
  SystemParameterHistoryEntryDto,
  SystemParameterKey,
  SystemParameterValuesDto,
} from "@/types/admin";

/**
 * Shared store of system parameters (TASK 19). It imports no other mock, so the review queues
 * (SLA), the system parameters screen and later the settlement mocks all read the same values.
 */

const NOW_MS = Date.now();
const DAY_MS = 24 * 3_600_000;
const daysAgo = (days: number) => new Date(NOW_MS - days * DAY_MS).toISOString();

const THAO: AdminActorDto = { account_id: "2c8e4b17-9f3a-4d6e-b1c5-7a0d3e9f6b42", name: "Lê Hoàng Phương Thảo" };
const HUY: AdminActorDto = { account_id: "a41d7e93-5c2b-4f8a-9e16-3b7c0d5f2a84", name: "Trương Quốc Huy" };

let values: SystemParameterValuesDto = {
  organizer_application_sla_business_days: 2,
  supplement_deadline_days: 14,
  supplement_reminder_days: 3,
  invitation_expiry_days: 7,
  refund_max_percent: 80,
  settlement_report_business_days: 3,
  payout_deadline_business_days: 15,
  sandbox_gateway_fee_bp: 200,
  sandbox_gateway_fixed_fee: 1_000,
};

const groups: Record<SystemParameterGroup, SystemParameterGroupMetaDto> = {
  REVIEW: { updated_at: daysAgo(40), updated_by: THAO },
  FINANCE: { updated_at: daysAgo(95), updated_by: HUY },
};

let history: SystemParameterHistoryEntryDto[] = [
  { id: "sp-h-4", group: "REVIEW", key: "supplement_deadline_days", previous: 10, next: 14, occurred_at: daysAgo(40), actor: THAO },
  { id: "sp-h-3", group: "REVIEW", key: "organizer_application_sla_business_days", previous: 3, next: 2, occurred_at: daysAgo(40), actor: THAO },
  { id: "sp-h-2", group: "FINANCE", key: "sandbox_gateway_fixed_fee", previous: 0, next: 1_000, occurred_at: daysAgo(95), actor: HUY },
  { id: "sp-h-1", group: "FINANCE", key: "payout_deadline_business_days", previous: 10, next: 15, occurred_at: daysAgo(180), actor: HUY },
];

export function getSystemParameterValues(): SystemParameterValuesDto {
  return { ...values };
}

export function getSystemParameterGroups(): Record<SystemParameterGroup, SystemParameterGroupMetaDto> {
  return { REVIEW: { ...groups.REVIEW }, FINANCE: { ...groups.FINANCE } };
}

export function listSystemParameterHistory(): SystemParameterHistoryEntryDto[] {
  return history.map((entry) => ({ ...entry }));
}

/** Applies a group's new values; logs each value that changed and stamps the group. */
export function setSystemParameters(group: SystemParameterGroup, next: Partial<SystemParameterValuesDto>, actor: AdminActorDto): void {
  const occurredAt = new Date().toISOString();
  const changed = (Object.keys(next) as SystemParameterKey[]).filter((key) => next[key] !== undefined && next[key] !== values[key]);
  if (changed.length === 0) return;
  history = [
    ...changed.map((key) => ({
      id: `sp-h-${Date.now()}-${key}`,
      group,
      key,
      previous: values[key],
      next: next[key] ?? values[key],
      occurred_at: occurredAt,
      actor,
    })),
    ...history,
  ];
  values = { ...values, ...next };
  groups[group] = { updated_at: occurredAt, updated_by: actor };
}
