/** Pagination metadata defined by the response standard (section 2.8). */
export interface PaginationMeta {
  total: number;
  page: number;
  page_size: number;
  has_next: boolean;
}

/** Page the Spring services return (`PageResponse` in common-core); `page` starts at 0. */
export interface SpringPageDto<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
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
  /** Machine-readable context of the error, e.g. the seat or class that was refused. */
  details?: unknown[];
}

/** Error response envelope: `{ error: { code, message, details } }`. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown[];
  };
}
