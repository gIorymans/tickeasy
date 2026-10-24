import { FeeRateValidationError, validateFeeRate, type FeeRateFieldError } from "@/lib/admin/fee-rate";
import type { ApiResponse } from "@/lib/api/types";
import type { FeeRateChangesInput, FeeRateEventDto, FeeRateOverviewDto } from "@/types/admin";
import { firstApprovalAt, listMockEventReviewRows, wasEventApproved } from "./admin-event-reviews.mock";
import { mockOrganizationSearchEntries } from "./admin-organizations.mock";
import { MOCK_CURRENT_ADMIN } from "./admin-review.mock";
import {
  getEventFeeRate,
  getLockedFeeRate,
  getOrganizationFeeRate,
  getPlatformFeeRate,
  listFeeRateHistory,
  lockFeeRate,
  setFeeRate,
} from "./fee-rates-store.mock";
import { withMockLatency } from "./mock-utils";
import { assertMockSession } from "./session.mock";

function organizationName(id: string): string {
  return mockOrganizationSearchEntries().find((org) => org.id === id)?.display_name ?? id;
}

function events(): FeeRateEventDto[] {
  // Only approved events have a frozen rate; a rejected new event can still be resubmitted.
  return listMockEventReviewRows().map((row) => ({
    id: row.id,
    name: row.event_name,
    organization_id: row.organizer_id,
    organization_name: organizationName(row.organizer_id),
    override: getEventFeeRate(row.id),
    locked: wasEventApproved(row) ? lockFeeRate(row.id, row.organizer_id, firstApprovalAt(row)) : getLockedFeeRate(row.id),
  }));
}

function overview(): FeeRateOverviewDto {
  const eventList = events();
  return {
    platform: getPlatformFeeRate(),
    organizations: mockOrganizationSearchEntries().map((org) => ({
      id: org.id,
      legal_name: org.legal_name,
      display_name: org.display_name,
      override: getOrganizationFeeRate(org.id),
    })),
    events: eventList,
    // History stores ids; show names instead.
    history: listFeeRateHistory().map((entry) => ({
      ...entry,
      target_name:
        entry.target_name === null
          ? null
          : entry.scope === "ORGANIZATION"
            ? organizationName(entry.target_name)
            : (eventList.find((event) => event.id === entry.target_name)?.name ?? entry.target_name),
    })),
  };
}

/** Mock of `GET /api/v1/admin/fee-rates` (TASK 18.1). */
export function mockGetFeeRates(signal?: AbortSignal): Promise<ApiResponse<FeeRateOverviewDto>> {
  assertMockSession();
  return withMockLatency(() => ({ data: overview(), meta: {} }), signal);
}

/**
 * Mock of `PUT /api/v1/admin/fee-rates` (TASK 18.2): every change is checked first, then all are
 * applied together. A new rate only affects events approved afterwards; frozen rates never change.
 */
export function mockSaveFeeRates(changes: FeeRateChangesInput): Promise<ApiResponse<FeeRateOverviewDto>> {
  assertMockSession();
  return withMockLatency(() => {
    const errors: Record<string, FeeRateFieldError> = {};
    if (changes.platform_bp !== null) {
      const error = validateFeeRate(changes.platform_bp);
      if (error) errors.platform = error;
    }
    changes.organizations.forEach((change) => {
      if (change.rate_bp === null) return;
      const error = validateFeeRate(change.rate_bp) ?? (change.note?.trim() ? null : "noteRequired");
      if (error) errors[`org:${change.id}`] = error;
    });
    const eventList = events();
    changes.events.forEach((change) => {
      const event = eventList.find((item) => item.id === change.id);
      if (!event || event.locked) throw new Error("Sự kiện đã chốt tỷ lệ phí khi duyệt nên không đổi được.");
      if (change.rate_bp === null) return;
      const error = validateFeeRate(change.rate_bp);
      if (error) errors[`event:${change.id}`] = error;
    });
    if (Object.keys(errors).length > 0) throw new FeeRateValidationError(errors);

    if (changes.platform_bp !== null) setFeeRate("PLATFORM", null, changes.platform_bp, null, MOCK_CURRENT_ADMIN);
    changes.organizations.forEach((change) =>
      setFeeRate("ORGANIZATION", change.id, change.rate_bp, change.note?.trim() || null, MOCK_CURRENT_ADMIN),
    );
    changes.events.forEach((change) => setFeeRate("EVENT", change.id, change.rate_bp, null, MOCK_CURRENT_ADMIN));
    return { data: overview(), meta: {} };
  }, undefined, 600);
}
