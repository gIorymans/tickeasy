import { readMockCookie } from "./mock-utils";

/**
 * Dev-panel switches of the admin area. The staff record, queue counts, global search, audit log
 * and document views always call Identity, so these cookies only drive the mock sign-in and the
 * render-failure page.
 *
 * `tickeasy_mock_platform_role=admin` lets the mock sign-in land on the admin area;
 * `tickeasy_mock_admin_failure=page` makes the "Việc cần xử lý" page throw while rendering, to try
 * the admin error page.
 */
export const MOCK_PLATFORM_ROLE_COOKIE = "tickeasy_mock_platform_role";
export const MOCK_ADMIN_FAILURE_COOKIE = "tickeasy_mock_admin_failure";

export type MockAdminFailure = "page";

/** Failure mode set on the dev page `/dev/mock`; null when none. */
export function readMockAdminFailure(): MockAdminFailure | null {
  return readMockCookie(MOCK_ADMIN_FAILURE_COOKIE) === "page" ? "page" : null;
}
