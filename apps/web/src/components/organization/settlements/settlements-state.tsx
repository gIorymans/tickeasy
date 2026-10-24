"use client";

import { InlineError } from "@/components/feedback/inline-error";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { ORG_ROUTES } from "@/config/org-routes";
import { isApiError } from "@/lib/api/api-error";
import { AccessDenied, OrgMessage } from "../access-denied";
import { SkeletonBlock } from "../ui/skeleton-block";

export function SettlementsLoading() {
  return <div role="status" className="flex flex-col gap-lg bg-surface p-lg">
    <span className="sr-only">Đang tải quyết toán...</span>
    <SkeletonBlock className="h-2xl w-2/3" />
    {[0, 1, 2, 3].map((row) => <SkeletonBlock key={row} className="h-table-row w-full" />)}
  </div>;
}

export function SettlementsError({ error, retry, embedded = false }: { error: unknown; retry: () => void; embedded?: boolean }) {
  if (isApiError(error) && error.status === 403) return <AccessDenied headingLevel={embedded ? "h2" : "h1"} />;
  if (isApiError(error) && error.status === 404) return <OrgMessage
    title="Không tìm thấy kỳ quyết toán" body="Kỳ quyết toán không tồn tại hoặc chưa được lập."
    headingLevel={embedded ? "h2" : "h1"}
    action={<ButtonLink href={ORG_ROUTES.settlements} variant="secondary" size="compact">Xem danh sách quyết toán</ButtonLink>} />;
  return <InlineError message="Không thể tải quyết toán. Vui lòng thử tải lại."
    action={<Button variant="secondary" size="compact" onClick={retry}>Thử lại</Button>} />;
}
