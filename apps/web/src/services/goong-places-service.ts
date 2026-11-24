import { z } from "zod";
import { GOONG_API_KEY } from "@/config/site";

const compoundSchema = z.object({ province: z.string().optional() });
const predictionSchema = z.object({
  place_id: z.string(),
  description: z.string(),
  structured_formatting: z.object({ main_text: z.string(), secondary_text: z.string().optional() }).optional(),
  compound: compoundSchema.optional(),
});
const detailSchema = z.object({
  name: z.string(),
  formatted_address: z.string(),
  geometry: z.object({ location: z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }) }),
  compound: compoundSchema.optional(),
});
const envelopeSchema = z.object({ status: z.string() });

export type VenuePrediction = z.infer<typeof predictionSchema>;
export type VenuePlaceDetail = z.infer<typeof detailSchema>;
export type VenueProviderErrorCode = "configuration" | "permission" | "quota" | "unavailable";

/** Safe provider error; never include a request URL containing the browser API key. */
export class VenueProviderError extends Error {
  constructor(public readonly code: VenueProviderErrorCode) {
    super(`VENUE_PROVIDER_${code.toUpperCase()}`);
    this.name = "VenueProviderError";
  }
}

/** Convert known Goong status values to actionable UI states without exposing provider payloads. */
export function venueProviderErrorCode(error: unknown): VenueProviderErrorCode {
  return error instanceof VenueProviderError ? error.code : "unavailable";
}

async function requestPlace(path: string, params: Record<string, string>, signal: AbortSignal): Promise<unknown> {
  if (!GOONG_API_KEY) throw new VenueProviderError("configuration");
  const url = new URL(path, "https://rsapi.goong.io");
  url.search = new URLSearchParams({ ...params, api_key: GOONG_API_KEY }).toString();
  const response = await fetch(url, {
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
    cache: "no-store",
    credentials: "omit",
  });
  if (response.status === 401 || response.status === 403) throw new VenueProviderError("permission");
  if (response.status === 429) throw new VenueProviderError("quota");
  if (!response.ok) throw new VenueProviderError("unavailable");
  const payload: unknown = await response.json();
  const { status } = envelopeSchema.parse(payload);
  if (["REQUEST_DENIED", "PERMISSION_DENIED", "INVALID_API_KEY"].includes(status)) throw new VenueProviderError("permission");
  if (["OVER_QUERY_LIMIT", "RESOURCE_EXHAUSTED"].includes(status)) throw new VenueProviderError("quota");
  if (status !== "OK" && status !== "ZERO_RESULTS") throw new VenueProviderError("unavailable");
  return payload;
}

/** Search Goong predictions in one autocomplete session. Rejects on provider or schema failures. */
export async function searchVenuePlaces(input: string, sessionToken: string, signal: AbortSignal): Promise<VenuePrediction[]> {
  const payload = await requestPlace("/Place/AutoComplete", { input, sessiontoken: sessionToken, more_compound: "true", limit: "8" }, signal);
  return z.object({ predictions: z.array(predictionSchema).optional() }).parse(payload).predictions ?? [];
}

export interface VenueReverseResult { name: string; address: string; province: string }

/** Resolve a map point to the nearest address; returns null when Goong has no match. */
export async function reverseGeocodeVenue(latitude: number, longitude: number, signal: AbortSignal): Promise<VenueReverseResult | null> {
  const payload = await requestPlace("/Geocode", { latlng: `${latitude},${longitude}` }, signal);
  const schema = z.object({ results: z.array(z.object({ name: z.string().optional(), formatted_address: z.string(), compound: compoundSchema.optional() })).optional() });
  const first = schema.parse(payload).results?.[0];
  if (!first) return null;
  const province = first.compound?.province || first.formatted_address.split(",").at(-1)?.trim() || "";
  return { name: first.name ?? "", address: first.formatted_address, province };
}

/** Resolve the selected prediction using the same session token. */
export async function getVenuePlaceDetail(placeId: string, sessionToken: string, signal: AbortSignal): Promise<VenuePlaceDetail> {
  const payload = await requestPlace("/Place/Detail", { place_id: placeId, sessiontoken: sessionToken }, signal);
  return z.object({ result: detailSchema }).parse(payload).result;
}
