"use client";

import { useSyncExternalStore } from "react";
import { IS_MOCK_API } from "@/config/api";
import { readMockAdminFailure } from "@/mocks/admin.mock";

const noSubscription = () => () => {};

/**
 * Mock mode only: throws while rendering when the dev page `/dev/mock` sets the admin failure
 * mode `page`, so the admin error boundary can be tried. The cookie is read on every render, so
 * clearing it and pressing "Thử lại" renders the page again.
 */
export function MockAdminRenderFailure() {
  const failure = useSyncExternalStore(
    noSubscription,
    () => (IS_MOCK_API ? readMockAdminFailure() : null),
    () => null,
  );
  if (failure === "page") {
    throw new Error("Mock render failure of an admin page (tickeasy_mock_admin_failure=page)");
  }
  return null;
}
