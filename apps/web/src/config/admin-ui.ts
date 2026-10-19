/** Rows per page offered by admin tables (ADMIN_DESIGN.md Components, table). */
export const ADMIN_PAGE_SIZES = [25, 50, 100] as const;
export const ADMIN_DEFAULT_PAGE_SIZE = 50;

/** Query string keys shared by every admin list, so a link reproduces the same view. */
export const ADMIN_LIST_PARAMS = {
  tab: "tab",
  keyword: "q",
  type: "type",
  sort: "sort",
  direction: "dir",
  page: "page",
  pageSize: "size",
} as const;

/** Zoom steps of the document viewer, in percent. */
export const DOCUMENT_ZOOM_STEPS = [100, 150, 200, 300] as const;

/** A diff with more fields than this opens with "Chỉ hiện trường đã đổi" switched on. */
export const DIFF_CHANGED_ONLY_THRESHOLD = 10;
