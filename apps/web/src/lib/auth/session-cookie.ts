/**
 * Name of the cookie that marks a signed-in browser. The route guard only checks
 * its presence; the gateway remains the authority on whether the session is valid.
 */
export const SESSION_COOKIE_NAME = "tickeasy_session";

/** Server-only refresh credential used by the Identity BFF routes. */
export const REFRESH_COOKIE_NAME = "tickeasy_refresh";
