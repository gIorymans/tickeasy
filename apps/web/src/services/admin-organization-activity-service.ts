import { toDebtListData } from "@/lib/admin/debts-map";
import { toSettlementListData } from "@/lib/admin/settlements-map";
import { loadDebtPage, loadSettlementPage } from "@/services/admin-finance-service";
import { fetchAllAdminEvents, fetchDefaultFeeRate } from "@/services/admin-service";
import type {
  AdminEventFeeSummaryResponse,
  DebtListQuery,
  DebtRowDto,
  OrganizationDetailDto,
  OrganizationEventDto,
  OrganizationEventState,
  SettlementListQuery,
} from "@/types/admin";

const PAGE_SIZE = 100;
/** Latest settlements and paid debts shown on a record; the queues hold the rest. */
const RECENT_SIZE = 20;

/** Events on sale and money still owed, by organization id; null when the owning service failed. */
export interface OrganizationFigures {
  onSale: Map<string, number> | null;
  unpaid: Map<string, number> | null;
}

export type OrganizationActivity = Pick<
  OrganizationDetailDto,
  "events" | "settlements" | "debts" | "on_sale_event_count" | "unpaid_debt_amount" | "default_fee_rate_bp"
>;

function eventState(event: AdminEventFeeSummaryResponse): OrganizationEventState {
  if (event.status === "APPROVED" || event.status === "PUBLISHED") return event.salePaused ? "SALE_PAUSED" : "ON_SALE";
  if (event.status === "PENDING_APPROVAL" || event.status === "COMPLETED" || event.status === "CANCELLED") return event.status;
  return "DRAFT";
}

function toOrganizationEvent(event: AdminEventFeeSummaryResponse): OrganizationEventDto {
  return {
    id: event.id,
    name: event.name.vi || event.name.en || event.slug,
    state: eventState(event),
    // Catalog's admin list carries no sessions and no author of a pause.
    next_show_at: null,
    paused_by_suspension: false,
  };
}

const debtQuery = (status: DebtListQuery["status"], organizer: string | null, page: number, pageSize: number): DebtListQuery => ({
  status,
  keyword: "",
  reason: null,
  organizer,
  sort: "createdAt",
  direction: "desc",
  page,
  pageSize,
});

async function loadUnpaidDebts(organizer: string | null, signal?: AbortSignal): Promise<DebtRowDto[]> {
  const rows: DebtRowDto[] = [];
  for (let page = 1, more = true; more; page += 1) {
    const query = debtQuery("UNPAID", organizer, page, PAGE_SIZE);
    const data = toDebtListData(await loadDebtPage(query, signal), query);
    rows.push(...data.items);
    more = data.meta.has_next;
  }
  return rows;
}

function sumBy<T>(items: T[], key: (item: T) => string, value: (item: T) => number): Map<string, number> {
  const totals = new Map<string, number>();
  for (const item of items) totals.set(key(item), (totals.get(key(item)) ?? 0) + value(item));
  return totals;
}

const orNull = <T>(request: Promise<T>): Promise<T | null> => request.catch(() => null);

/** Figures of every organization at once, so the list needs no request per row. */
export async function fetchOrganizationFigures(signal?: AbortSignal): Promise<OrganizationFigures> {
  const [events, debts] = await Promise.all([orNull(fetchAllAdminEvents(signal)), orNull(loadUnpaidDebts(null, signal))]);
  return {
    onSale: events && sumBy(events, (event) => event.orgId, (event) => (eventState(event) === "ON_SALE" ? 1 : 0)),
    unpaid: debts && sumBy(debts, (debt) => debt.organizer_id, (debt) => debt.remaining_amount),
  };
}

/**
 * What Catalog and Analytics hold about one organization. Each part is null when its service
 * failed, so one outage does not hide the others.
 */
export async function fetchOrganizationActivity(organizationId: string, signal?: AbortSignal): Promise<OrganizationActivity> {
  const settlementQuery: SettlementListQuery = {
    status: "" as SettlementListQuery["status"],
    keyword: "",
    organizer: organizationId,
    event: null,
    dMilestone: null,
    nearPayoutDue: false,
    sort: "payoutDueAt",
    direction: "desc",
    page: 1,
    pageSize: RECENT_SIZE,
  };
  const paidQuery = debtQuery("PAID", organizationId, 1, RECENT_SIZE);
  const [events, settlements, unpaid, paid, fee] = await Promise.all([
    orNull(fetchAllAdminEvents(signal, organizationId)),
    orNull(loadSettlementPage(settlementQuery, signal).then((page) => toSettlementListData(page, settlementQuery).items)),
    orNull(loadUnpaidDebts(organizationId, signal)),
    orNull(loadDebtPage(paidQuery, signal).then((page) => toDebtListData(page, paidQuery).items)),
    orNull(fetchDefaultFeeRate(signal)),
  ]);
  const mapped = events?.map(toOrganizationEvent) ?? null;
  return {
    events: mapped,
    on_sale_event_count: mapped && mapped.filter((event) => event.state === "ON_SALE").length,
    settlements,
    debts: unpaid && paid && [...unpaid, ...paid],
    unpaid_debt_amount: unpaid && unpaid.reduce((sum, debt) => sum + debt.remaining_amount, 0),
    default_fee_rate_bp: fee?.defaultFeeRateBp ?? null,
  };
}
