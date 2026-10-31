import { IS_MOCK_API, isMockApiDomain } from "@/config/api";
import { ApiError } from "@/lib/api/api-error";
import { readMockCookie, withMockLatency } from "@/mocks/mock-utils";
import { MOCK_PROMOTIONS_COOKIE, mockGetPromotions, mockListVouchers, mockSaveGroupOffer, mockSaveVoucher, mockToggleVoucher } from "@/mocks/org-promotions.mock";
import { fetchOrgGroupOffers, fetchOrgTicketClasses, saveOrgGroupOfferToCatalog } from "@/services/org-event-ticketing-service";
import type { ApiResponse } from "@/lib/api/types";
import type { GroupOfferValues, OrgPromotionsDto, VoucherValues } from "@/types/org-promotions";

/** Ticket classes and group discounts live in the catalog; vouchers wait for the Booking contract. */
const IS_CATALOG_REAL = !isMockApiDomain("org-events");

function requireAdapter() { if (!IS_MOCK_API) throw new ApiError("BOOKING_PROMOTIONS_UNAVAILABLE", "Promotion Gateway is not connected", 503); }

/**
 * Load organizer promotions. Catalog data is real; vouchers have no Gateway contract yet, so they
 * come from the browser mock in mock mode and are empty otherwise.
 * @throws ApiError when a catalog request fails
 */
export async function loadOrgPromotions(eventId: string, signal?: AbortSignal): Promise<ApiResponse<OrgPromotionsDto>> {
  if (IS_CATALOG_REAL) {
    const [ticket_classes, group_offers] = await Promise.all([fetchOrgTicketClasses(eventId, signal), fetchOrgGroupOffers(eventId, signal)]);
    return { data: { ticket_classes, group_offers, vouchers: IS_MOCK_API ? mockListVouchers(eventId) : [], fee_rate_bp: null }, meta: {} };
  }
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
export async function saveOrgGroupOffer(eventId: string, id: string | null, values: GroupOfferValues): Promise<unknown> {
  if (IS_CATALOG_REAL) return saveOrgGroupOfferToCatalog(eventId, id, values);
  requireAdapter(); return withMockLatency(() => mockSaveGroupOffer(eventId, id, values));
}
