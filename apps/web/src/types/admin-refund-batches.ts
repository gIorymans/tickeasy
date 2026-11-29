import type { RefundBatchItemApi, RefundBatchProgressApi } from "./admin-api";

export interface RefundBatchItemView extends RefundBatchItemApi {
  retryable: boolean;
}

export interface RefundBatchView extends Omit<RefundBatchProgressApi, "items"> {
  items: RefundBatchItemView[];
  finishedItems: number;
}
