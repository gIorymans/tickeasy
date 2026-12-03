import type {
  DashboardGmvApi,
  DashboardSummaryApi,
  DashboardTopEventsApi,
} from "@/types/admin-api";
import type { DashboardOverviewDto, DashboardTopEventDto } from "@/types/admin";

function localizedName(vi: string | null, en: string | null, fallback: string) {
  const vietnamese = vi ?? en ?? fallback;
  const english = en ?? vi ?? fallback;
  return { vi: vietnamese, en: english };
}

function toTopEvent(item: DashboardTopEventsApi["items"][number]): DashboardTopEventDto {
  return {
    id: item.eventId,
    name: localizedName(item.eventNameVi, item.eventNameEn, item.eventId),
    organization_name: item.organizationId ?? "—",
    gmv: item.gmv,
    tickets_sold: item.ticketsSold,
    platform_fee: item.platformFeeAmount,
  };
}

export function toDashboardOverview(
  summary: DashboardSummaryApi,
  gmv: DashboardGmvApi,
  topEvents: DashboardTopEventsApi,
): DashboardOverviewDto {
  return {
    range: { from: summary.from, to: summary.to },
    previous_range: { from: summary.previousFrom, to: summary.previousTo },
    bucket: "DAY",
    metrics: {
      gmv: { current: summary.current.gmv, previous: summary.previous.gmv },
      active_organizations: {
        current: summary.current.newOrganizersCount,
        previous: summary.previous.newOrganizersCount,
      },
      events_on_sale: {
        current: summary.current.newEventsCount,
        previous: summary.previous.newEventsCount,
      },
      tickets_sold: {
        current: summary.current.ticketsSold,
        previous: summary.previous.ticketsSold,
      },
      platform_fee_revenue: {
        current: summary.current.platformFeeRevenue,
        previous: summary.previous.platformFeeRevenue,
      },
      tickets_refunded: {
        current: summary.current.ticketsRefunded,
        previous: summary.previous.ticketsRefunded,
      },
    },
    series: gmv.points.map((point) => ({
      date: point.date,
      previous_date: point.previousDate,
      gmv: point.gmv,
      previous_gmv: point.previousGmv,
    })),
    top_events: topEvents.items.map(toTopEvent),
  };
}
