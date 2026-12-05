import { fetchUser } from "@/services/admin-account-service";
import { fetchOrganization } from "@/services/admin-organization-service";
import type { OrganizationDetailDto } from "@/types/admin";

/** How long a looked-up record is reused, so one screen asks Identity once per id. */
const LOOKUP_TTL_MS = 60_000;
/** Identity has no batch read for admins; this keeps a page of rows from opening dozens of requests at once. */
const LOOKUP_CONCURRENCY = 6;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cached<T>(load: (id: string) => Promise<T | null>): (id: string) => Promise<T | null> {
  const entries = new Map<string, { at: number; value: Promise<T | null> }>();
  return (id) => {
    const hit = entries.get(id);
    if (hit && Date.now() - hit.at < LOOKUP_TTL_MS) return hit.value;
    // A name is decoration: a failed lookup leaves the id on screen and is asked again next time.
    const value = load(id).catch(() => {
      entries.delete(id);
      return null;
    });
    entries.set(id, { at: Date.now(), value });
    return value;
  };
}

const accountName = cached(async (id) => {
  const user = await fetchUser(id);
  return user ? user.full_name || user.display_name || user.email : null;
});

const organization = cached<OrganizationDetailDto>((id) => fetchOrganization(id));

async function lookup<T>(ids: readonly (string | null | undefined)[], read: (id: string) => Promise<T | null>): Promise<Map<string, T>> {
  const pending = [...new Set(ids.filter((id): id is string => Boolean(id) && UUID_PATTERN.test(id as string)))];
  const found = new Map<string, T>();
  const worker = async () => {
    for (let id = pending.pop(); id !== undefined; id = pending.pop()) {
      const value = await read(id);
      if (value !== null) found.set(id, value);
    }
  };
  await Promise.all(Array.from({ length: Math.min(LOOKUP_CONCURRENCY, pending.length) }, worker));
  return found;
}

/** Names of the accounts that can be read, by account id; others are left out. */
export function fetchAccountNames(ids: readonly (string | null | undefined)[]): Promise<Map<string, string>> {
  return lookup(ids, accountName);
}

/** Organizations that can be read, by organization id; others are left out. */
export function fetchOrganizationsById(ids: readonly (string | null | undefined)[]): Promise<Map<string, OrganizationDetailDto>> {
  return lookup(ids, organization);
}
