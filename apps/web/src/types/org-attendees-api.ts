import { z } from "zod";

export const attendeeStatusSchema = z.enum([
  "VALID",
  "CANCELLATION_PENDING",
  "CHECKED_IN",
  "VOIDED",
]);

export const attendeeApiSchema = z.object({
  id: z.string(),
  orderId: z.string(),
  sessionId: z.string(),
  customerName: z.string().nullable(),
  customerPhoneMasked: z.string().nullable(),
  customerEmailMasked: z.string().nullable(),
  ticketClassName: z.string().nullable(),
  seatLabel: z.string().nullable(),
  status: attendeeStatusSchema,
  checkedInAt: z.string().nullable(),
  issuedAt: z.string().nullable(),
});

export type AttendeeApi = z.infer<typeof attendeeApiSchema>;

export const attendeePageApiSchema = z.object({
  content: z.array(attendeeApiSchema),
  page: z.number().int(),
  size: z.number().int(),
  totalElements: z.number().int(),
  totalPages: z.number().int(),
  ticketClasses: z.array(z.string()),
});

export type AttendeePageApi = z.infer<typeof attendeePageApiSchema>;

export const attendeeExportStatusSchema = z.enum([
  "PENDING",
  "PROCESSING",
  "COMPLETED",
  "FAILED",
]);

export const attendeeExportApiSchema = z.object({
  exportId: z.string(),
  eventId: z.string(),
  status: attendeeExportStatusSchema,
  fileName: z.string().nullable(),
  rowCount: z.number().int().nullable(),
  downloadUrl: z.string().nullable(),
  errorMessage: z.string().nullable(),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
  expiresAt: z.string().nullable(),
});

export type AttendeeExportApi = z.infer<typeof attendeeExportApiSchema>;
