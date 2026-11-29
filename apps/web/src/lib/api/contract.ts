import type { z } from "zod";
import { API_ERROR_CODES, ApiError } from "./api-error";

export function readContract<T>(schema: z.ZodType<T>, value: unknown, endpoint: string): T {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  const issue = result.error.issues[0];
  const path = issue && issue.path.length > 0 ? issue.path.join(".") : "payload";
  const message = issue ? issue.message : "invalid payload";
  throw new ApiError(API_ERROR_CODES.contractMismatch, `${endpoint} ${path}: ${message}`, 502);
}
