import { z } from "zod";

export const localizedTextSchema = z.object({
  vi: z.string().nullable(),
  en: z.string().nullable(),
});

export const catalogEventApiSchema = z.object({
  id: z.string(),
  saleStartAt: z.string().nullable(),
});

export type CatalogEventApi = z.infer<typeof catalogEventApiSchema>;

export const catalogTicketTypeApiSchema = z.object({
  id: z.string(),
  name: localizedTextSchema,
  price: z.number().int().nullable(),
  totalQuantity: z.number().int().nullable(),
  saleStartAt: z.string().nullable(),
});

export type CatalogTicketTypeApi = z.infer<typeof catalogTicketTypeApiSchema>;

export const sessionCheckinItemSchema = z.object({
  sessionId: z.string(),
  status: z.string().nullable(),
  startsAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  checkinOpensAt: z.string().nullable(),
  checkinClosesAt: z.string().nullable(),
  totalTickets: z.number().int(),
  checkedInTickets: z.number().int(),
  updatedAt: z.string().nullable(),
});

export type SessionCheckinItemApi = z.infer<typeof sessionCheckinItemSchema>;

export const ticketClassBreakdownSchema = z.object({
  ticketClassId: z.string(),
  ticketClassName: z.string().nullable(),
  ticketsSold: z.number().int(),
  ticketsRefunded: z.number().int(),
  grossAmount: z.number().int(),
  refundedAmount: z.number().int(),
  netAmount: z.number().int(),
});

export type TicketClassBreakdownApi = z.infer<typeof ticketClassBreakdownSchema>;

export const dailySaleItemSchema = z.object({
  ticketClassId: z.string(),
  ticketClassName: z.string().nullable(),
  salesDate: z.string(),
  ticketsSold: z.number().int(),
  ticketsRefunded: z.number().int(),
  grossAmount: z.number().int(),
  refundedAmount: z.number().int(),
  netAmount: z.number().int(),
});

export type DailySaleItemApi = z.infer<typeof dailySaleItemSchema>;

export const overviewReportApiSchema = z.object({
  eventId: z.string(),
  currency: z.string(),
  salesFrom: z.string(),
  salesThrough: z.string(),
  updatedAt: z.string(),
  serverTime: z.string(),
  ticketClasses: z.array(ticketClassBreakdownSchema),
  dailySales: z.array(dailySaleItemSchema),
  sessions: z.array(sessionCheckinItemSchema),
});

export type OverviewReportApi = z.infer<typeof overviewReportApiSchema>;

export const salesDailyApiSchema = z.object({
  eventId: z.string(),
  from: z.string(),
  to: z.string(),
  currency: z.string(),
  totalTicketsSold: z.number().int(),
  totalTicketsRefunded: z.number().int(),
  totalGrossAmount: z.number().int(),
  totalRefundedAmount: z.number().int(),
  totalNetAmount: z.number().int(),
  items: z.array(dailySaleItemSchema),
});

export type SalesDailyApi = z.infer<typeof salesDailyApiSchema>;

export const checkinStatsApiSchema = z.object({
  eventId: z.string(),
  totalTickets: z.number().int(),
  checkedInTickets: z.number().int(),
  checkinRatePercent: z.number(),
  sessions: z.array(sessionCheckinItemSchema),
});

export type CheckinStatsApi = z.infer<typeof checkinStatsApiSchema>;
