import type { LocalizedTextDto } from "./catalog";
import type { OrgSessionStatus } from "./organization";

/** Gateway projection of analytics read models joined with catalog inventory and check-in windows. */
export interface OrgEventOverviewDto {
  event_id: string;
  /** Null while the event has no sales opening configured. */
  sales_open_at: string | null;
  sales_from: string;
  sales_through: string;
  updated_at: string;
  server_time: string;
  currency: "VND";
  ticket_classes: { id: string; name: LocalizedTextDto; price: number }[];
  inventory: { session_id: string; ticket_class_id: string; total_quantity: number; tickets_sold: number; gross_amount: number; tickets_refunded: number }[];
  daily_sales: { ticket_class_id: string; sales_date: string; tickets_sold: number; gross_amount: number }[];
  sessions: { id: string; starts_at: string; status: OrgSessionStatus; checkin_opens_at: string; checkin_closes_at: string; total_tickets: number; checked_in_tickets: number; updated_at: string }[];
}

export type OverviewSession = OrgEventOverviewDto["sessions"][number];
export interface OverviewTicketRow {
  id: string;
  name: string;
  price: number;
  total: number;
  sold: number;
  gross: number;
  refunded: number;
}
export interface OverviewDay {
  date: string;
  sold: number;
  gross: number;
  values: { sold: number; gross: number }[];
}
