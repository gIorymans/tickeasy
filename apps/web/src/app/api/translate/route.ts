import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE_NAME } from "@/lib/auth/session-cookie";

const ENDPOINT = "https://translation.googleapis.com/language/translate/v2";
const LOCALES = new Set(["vi", "en"]);
const MAX_ITEMS = 80;
const MAX_CHARS = 40_000;

interface Item { text: string; html?: boolean }

function parse(body: unknown): { source: string; target: string; items: Item[] } | null {
  if (typeof body !== "object" || body === null) return null;
  const { source, target, items } = body as Record<string, unknown>;
  if (typeof source !== "string" || typeof target !== "string" || !LOCALES.has(source) || !LOCALES.has(target) || source === target) return null;
  if (!Array.isArray(items) || items.length === 0 || items.length > MAX_ITEMS) return null;
  const clean: Item[] = [];
  let chars = 0;
  for (const item of items) {
    if (typeof item !== "object" || item === null || typeof (item as Item).text !== "string") return null;
    chars += (item as Item).text.length;
    clean.push({ text: (item as Item).text, html: (item as Item).html === true });
  }
  return chars > MAX_CHARS ? null : { source, target, items: clean };
}

const ATTEMPTS = 3;
const ATTEMPT_TIMEOUT_MS = 4_000;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * One Google call per format; the text is sent in the body and the key stays on the server.
 * Google answers 502/503 or stalls now and then, so a failed attempt is retried quickly instead of waiting it out.
 */
async function translateBatch(key: string, texts: string[], source: string, target: string, format: "text" | "html"): Promise<string[]> {
  if (texts.length === 0) return [];
  let failure = "";
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      const response = await fetch(`${ENDPOINT}?key=${encodeURIComponent(key)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ q: texts, source, target, format }),
        cache: "no-store",
        signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
      });
      if (response.ok) {
        const json = (await response.json()) as { data?: { translations?: { translatedText: string }[] } };
        const translations = json.data?.translations;
        if (!translations || translations.length !== texts.length) throw new Error("translate shape");
        return translations.map((entry) => entry.translatedText);
      }
      failure = `translate ${response.status}`;
      if (response.status < 500 && response.status !== 429) throw new Error(`${failure}: ${(await response.text()).slice(0, 500)}`);
    } catch (error) {
      if (error instanceof Error && !/^translate (5|429)/.test(error.message) && error.name !== "TimeoutError" && error.name !== "TypeError") throw error;
      failure = error instanceof Error ? `${error.name}: ${error.message}` : "unknown";
    }
    if (attempt < ATTEMPTS) await wait(300 * attempt);
  }
  throw new Error(`${failure} after ${ATTEMPTS} attempts`);
}

/** Server-side proxy to Google Cloud Translation, for signed-in organizers only. */
export async function POST(request: NextRequest): Promise<Response> {
  if (!request.cookies.get(SESSION_COOKIE_NAME)?.value) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const key = process.env.GOOGLE_TRANSLATE_API_KEY;
  if (!key) return NextResponse.json({ error: "not_configured" }, { status: 503 });
  const body = parse(await request.json().catch(() => null));
  if (!body) return NextResponse.json({ error: "invalid_request" }, { status: 400 });

  try {
    const plainIndexes = body.items.flatMap((item, index) => (item.html ? [] : [index]));
    const htmlIndexes = body.items.flatMap((item, index) => (item.html ? [index] : []));
    const [plain, html] = await Promise.all([
      translateBatch(key, plainIndexes.map((index) => body.items[index].text), body.source, body.target, "text"),
      translateBatch(key, htmlIndexes.map((index) => body.items[index].text), body.source, body.target, "html"),
    ]);
    const texts = new Array<string>(body.items.length);
    plainIndexes.forEach((index, position) => { texts[index] = plain[position]; });
    htmlIndexes.forEach((index, position) => { texts[index] = html[position]; });
    return NextResponse.json({ texts });
  } catch (error) {
    console.error("[api/translate]", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "provider_failed" }, { status: 502 });
  }
}
