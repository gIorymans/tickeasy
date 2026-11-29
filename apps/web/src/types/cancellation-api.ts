import { z } from "zod";

export const cancellationQuoteApiSchema = z.object({
  orderId: z.string(),
  isCancellable: z.boolean(),
  blockedReason: z.string().nullable(),
  refundBaseAmount: z.number().int(),
  refundRateBp: z.number().int(),
  refundAmount: z.number().int(),
  retainedAmount: z.number().int(),
  appliedMinHoursBeforeSession: z.number().int().nullable(),
  nextTier: z
    .object({
      startsAt: z.string(),
      refundRateBp: z.number().int(),
    })
    .nullable(),
  voucher: z
    .object({
      code: z.string(),
      discountAmount: z.number().int(),
    })
    .nullable(),
  tickets: z.array(
    z.object({
      orderItemId: z.string(),
      ticketTypeId: z.string().nullable(),
      ticketClassName: z.string().nullable(),
      seatLabel: z.string().nullable(),
      paidPrice: z.number().int(),
      ticketId: z.string().nullable(),
      ticketStatus: z.string().nullable(),
    }),
  ),
  evaluatedAt: z.string(),
});

export type CancellationQuoteApi = z.infer<typeof cancellationQuoteApiSchema>;

export const orderCancellationApiSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  status: z.string(),
  orderStatus: z.string(),
  refundStatus: z.string(),
  reason: z.string().nullable(),
  appliedMinHoursBeforeSession: z.number().int().nullable(),
  refundRateBp: z.number().int(),
  refundBaseAmount: z.number().int(),
  refundAmount: z.number().int(),
  retainedAmount: z.number().int(),
  paymentRefundId: z.string().nullable(),
  failureCode: z.string().nullable(),
  requestedAt: z.string(),
  completedAt: z.string().nullable(),
  updatedAt: z.string(),
});

export type OrderCancellationApi = z.infer<typeof orderCancellationApiSchema>;
