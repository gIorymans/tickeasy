/** Pagination metadata defined by the response standard (section 2.8). */
export interface PaginationMeta {
  total: number;
  page: number;
  page_size: number;
  has_next: boolean;
}

/** Successful response envelope: `{ data, meta }`. */
export interface ApiResponse<TData, TMeta = Record<string, never>> {
  data: TData;
  meta: TMeta;
}

/**
 * Error envelope the gateway and the Spring services send today (`ApiResponse` in common-core):
 * `{ success: false, status, code, message }`.
 */
export interface GatewayErrorBody {
  success: false;
  status: number;
  code: string;
  message?: string;
}

/** Error response envelope: `{ error: { code, message, details } }`. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown[];
  };
}
