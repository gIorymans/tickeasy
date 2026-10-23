import { IS_MOCK_API } from "@/config/api";
import { ApiError } from "@/lib/api/api-error";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import { MOCK_PROMOTIONS_COOKIE, mockGetPromotions, mockSaveGroupOffer, mockSaveVoucher, mockToggleVoucher } from "@/mocks/org-promotions.mock";
import type { GroupOfferValues, VoucherValues } from "@/types/org-promotions";

function requireAdapter() { if (!IS_MOCK_API) throw new ApiError("BOOKING_PROMOTIONS_UNAVAILABLE", "Promotion Gateway is not connected", 503); }

/** Load organizer promotions; non-mock mode fails visibly until the Gateway contract is available. */
export async function loadOrgPromotions(eventId: string, signal?: AbortSignal) {
  requireAdapter();
  return withMockLatency(() => mockGetPromotions(eventId), signal, readMockCookie(MOCK_PROMOTIONS_COOKIE) === "loading" ? 8_000 : 300);
}
/** Save validated voucher conditions without losing entered values on failure. */
export async function saveOrgVoucher(eventId: string, id: string | null, values: VoucherValues, publish: boolean) {
  requireAdapter(); return withMockLatency(() => mockSaveVoucher(eventId, id, values, publish));
}
/** Pause or reactivate an existing code after fresh authorization checks. */
export async function toggleOrgVoucher(eventId: string, id: string) {
  requireAdapter(); return withMockLatency(() => mockToggleVoucher(eventId, id));
}
/** Create or edit automatic group discount conditions. */
export async function saveOrgGroupOffer(eventId: string, id: string | null, values: GroupOfferValues) {
  requireAdapter(); return withMockLatency(() => mockSaveGroupOffer(eventId, id, values));
}
