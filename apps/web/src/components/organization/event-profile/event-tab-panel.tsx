"use client";

import { useTranslations } from "next-intl";
import type { EventTabKey } from "@/config/org-routes";
import { AccessDenied, OrgMessage } from "../access-denied";
import { OrgPendingPanel } from "../org-page";
import { useOrgWorkspace } from "../org-workspace-context";
import { useProfileEvent } from "./event-profile-context";
import { useVisibleEventTabs } from "./event-tabs";
import { EventOverviewScreen } from "../event-overview/event-overview-screen";
import { ApprovedEventEditScreen } from "../event-edit/approved-event-edit-screen";
import { PromotionsScreen } from "../promotions/promotions-screen";
import { AttendeesScreen } from "../attendees/attendees-screen";
import { BroadcastsScreen } from "../broadcasts/broadcasts-screen";
import { StaffScreen } from "../staff/staff-screen";
import { SettlementDetailScreen } from "../settlements/settlement-detail-screen";

/**
 * Content area of one event tab; unfinished tab screens are explicitly identified.
 * The settlement tab is refused to event managers and hidden until a settlement exists.
 */
export function EventTabPanel({ tab }: { tab: EventTabKey }) {
  const tAccess = useTranslations("OrgAccess");
  const event = useProfileEvent();
  const { can } = useOrgWorkspace();
  const visibleTabs = useVisibleEventTabs(event);

  if (tab === "settlement" && !can("viewFinance")) return <AccessDenied headingLevel="h2" />;
  if (!visibleTabs.includes(tab)) {
    return (
      <OrgMessage title={tAccess("notFoundTitle")} body={tAccess("notFoundBody")} headingLevel="h2" />
    );
  }
  if (tab === "overview") return <EventOverviewScreen />;
  if (tab === "promotions") return <PromotionsScreen />;
  if (tab === "attendees") return <AttendeesScreen />;
  if (tab === "notifications") return <BroadcastsScreen />;
  if (tab === "info" || tab === "sessions" || tab === "ticketClasses") return <ApprovedEventEditScreen section={tab} />;
  if (tab === "staff") return <StaffScreen eventId={event.id} />;
  if (tab === "settlement") return <SettlementDetailScreen reference={{ eventId: event.id }} />;
  return <OrgPendingPanel title={String(tab)} headingLevel="h2" />;
}
