import { z } from "zod";
import { htmlToPlainText } from "@/lib/format/html-text";
import { draftSessionSchema } from "./event-sessions";
import { emptyTicketing, ticketingSchema } from "./event-ticketing";
import { refundPolicySchema, salesPolicySchema } from "./event-policy";

const bilingual = z.object({ vi: z.string(), en: z.string() });
const rule = z.object({ id: z.string(), text: bilingual });
// Earlier local drafts stored one newline-delimited string per language.
const draftRules = z.union([z.array(rule), bilingual]).transform((value) => {
  if (Array.isArray(value)) return value;
  const vi = value.vi.split(/\r?\n/).filter((text) => text.trim());
  const en = value.en.split(/\r?\n/).filter((text) => text.trim());
  return Array.from({ length: Math.max(vi.length, en.length) }, (_, index) => ({
    id: `restored-rule-${index}`, text: { vi: vi[index] ?? "", en: en[index] ?? "" },
  }));
});

/** Editable subset of catalog `events`; incomplete fields are valid in a draft. */
export const eventDraftSchema = z.object({
  ticketing: ticketingSchema.default(emptyTicketing),
  saleStartAt: z.iso.datetime().nullable().default(null),
  saleEndAt: z.iso.datetime().nullable().default(null),
  salesPolicy: salesPolicySchema.default({ maxTicketsPerAccount: null, waitingRoomEnabled: false, recipientIdentityRequired: false }),
  refundPolicy: refundPolicySchema.default({ type: "NON_REFUNDABLE", tiers: [] }),
  sessions: z.array(draftSessionSchema).default([]),
  /** Language the organizer writes in; the other language is an optional translation. */
  contentLocale: z.enum(["vi", "en"]).default("vi"),
  name: bilingual,
  categoryId: z.string(),
  bannerUrl: z.string(),
  bannerName: z.string(),
  description: bilingual,
  rules: draftRules,
  faqs: z.array(z.object({ id: z.string(), question: bilingual, answer: bilingual })),
  venue: z.object({
    name: bilingual,
    cityCode: z.string(),
    cityName: bilingual.default({ vi: "", en: "" }),
    address: bilingual,
    latitude: z.number().nullable(),
    longitude: z.number().nullable(),
    maxCapacity: z.number().nullable(),
  }),
});

export type EventDraftValues = z.infer<typeof eventDraftSchema>;
export type DraftIssue = { field: string; key: "required" | "capacityInvalid" | "coordinatesInvalid"; label: string };

/** Empty, deliberately unfilled draft for the first event-creation step. */
export function emptyEventDraft(): EventDraftValues {
  return {
    ticketing: emptyTicketing(), saleStartAt: null, saleEndAt: null,
    salesPolicy: { maxTicketsPerAccount: null, waitingRoomEnabled: false, recipientIdentityRequired: false },
    refundPolicy: { type: "NON_REFUNDABLE", tiers: [] },
    sessions: [], contentLocale: "vi",
    name: { vi: "", en: "" }, categoryId: "", bannerUrl: "", bannerName: "",
    description: { vi: "", en: "" }, rules: [], faqs: [],
    venue: { name: { vi: "", en: "" }, cityCode: "", cityName: { vi: "", en: "" }, address: { vi: "", en: "" }, latitude: null, longitude: null, maxCapacity: null },
  };
}

/** Completeness checks for continuing; saving a draft never requires complete fields. */
export function getEventDraftIssues(values: EventDraftValues): DraftIssue[] {
  const issues: DraftIssue[] = [];
  const requireText = (field: string, value: string, label: string) => {
    if (!value.trim()) issues.push({ field, key: "required", label });
  };
  // Only the language the organizer writes in is required; the translation is optional.
  const lang = values.contentLocale;
  for (const key of ["name", "description"] as const) {
    requireText(`${key}.${lang}`, key === "description" ? htmlToPlainText(values[key][lang]) : values[key][lang], key);
  }
  requireText(`venue.name.${lang}`, values.venue.name[lang], "venueName");
  requireText(`venue.address.${lang}`, values.venue.address[lang], "address");
  values.rules.forEach((item, index) => requireText(`rules.${index}.text.${lang}`, item.text[lang], "rules"));
  values.faqs.forEach((faq, index) => {
    for (const key of ["question", "answer"] as const) requireText(`faqs.${index}.${key}.${lang}`, faq[key][lang], "faq");
  });
  requireText("categoryId", values.categoryId, "category");
  requireText("bannerUrl", values.bannerUrl, "banner");
  requireText("venue.cityCode", values.venue.cityCode, "city");
  const { latitude, longitude, maxCapacity } = values.venue;
  if (latitude === null || longitude === null || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
    issues.push({ field: "venue.latitude", key: "coordinatesInvalid", label: "coordinates" });
  }
  // Optional licensed capacity: empty means the zones are the only ceiling.
  if (maxCapacity !== null && (!Number.isSafeInteger(maxCapacity) || maxCapacity <= 0)) issues.push({ field: "venue.maxCapacity", key: "capacityInvalid", label: "capacity" });
  return issues;
}

/** Allow only basic editor formatting, with no attributes, scripts or embedded content. Browser only. */
export function sanitizeDescription(html: string): string {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  const allowed = new Set(["P", "BR", "DIV", "STRONG", "B", "EM", "I", "UL", "OL", "LI", "H2", "H3"]);
  const clean = (node: Node): string => {
    if (node.nodeType === Node.TEXT_NODE) return (node.textContent ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    if (!(node instanceof Element) || ["SCRIPT", "STYLE", "IFRAME", "OBJECT", "TEMPLATE"].includes(node.tagName)) return "";
    const children = Array.from(node.childNodes).map(clean).join("");
    if (!allowed.has(node.tagName)) return children;
    const tag = node.tagName.toLowerCase();
    return tag === "br" ? "<br>" : `<${tag}>${children}</${tag}>`;
  };
  return Array.from(parsed.body.childNodes).map(clean).join("");
}
