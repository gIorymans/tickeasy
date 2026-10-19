"use client";

import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { InlineError } from "@/components/feedback/inline-error";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { ORG_ROUTES } from "@/config/org-routes";
import { useOrgEvent } from "@/hooks/use-org-event";
import { API_ERROR_CODES, isApiError } from "@/lib/api/api-error";
import { AccessDenied, OrgMessage } from "../access-denied";
import { OrgPageContainer } from "../org-page";
import { SkeletonBlock } from "../ui/skeleton-block";
import { EventHeader } from "./event-header";
import { EventProfileProvider } from "./event-profile-context";
import { EventStatusNotices } from "./event-status-notices";
import { EventTabs } from "./event-tabs";

const MEMBERSHIP_CHANGE_CODES: ReadonlySet<string> = new Set([
  API_ERROR_CODES.orgRoleChanged,
  API_ERROR_CODES.orgMembershipRevoked,
]);

/**
 * Frame shared by every tab of one event: header, status notices and the tab row, then the
 * tab content. An event manager opening an event they are not assigned to gets
 * "Không có quyền truy cập" instead (permission matrix 6.2).
 * @param eventId catalog `events` id from the URL
 */
export function EventProfile({ eventId, children }: { eventId: string; children: ReactNode }) {
  const t = useTranslations("EventProfile");
  const tAccess = useTranslations("OrgAccess");
  const query = useOrgEvent(eventId);
  const errorCode = isApiError(query.error) ? query.error.code : null;

  if (errorCode === API_ERROR_CODES.orgEventForbidden) {
    return (
      <OrgPageContainer>
        <AccessDenied scope="event" />
      </OrgPageContainer>
    );
  }

  if (errorCode === API_ERROR_CODES.eventNotFound) {
    return (
      <OrgPageContainer>
        <OrgMessage
          title={t("notFoundTitle")}
          body={t("notFoundBody")}
          action={
            <ButtonLink href={ORG_ROUTES.events} variant="secondary" size="compact">
              {tAccess("backToEvents")}
            </ButtonLink>
          }
        />
      </OrgPageContainer>
    );
  }

  const event = query.data;
  // A membership change is handled by the workspace shell, which reloads the membership and
  // then this query; keep the placeholder until then.
  if (!event && (query.isPending || (errorCode !== null && MEMBERSHIP_CHANGE_CODES.has(errorCode)))) {
    return <EventProfileSkeleton label={t("loading")} />;
  }

  if (!event) {
    return (
      <OrgPageContainer>
        <InlineError
          message={t("loadFailed")}
          action={
            <Button variant="secondary" size="compact" onClick={() => void query.refetch()}>
              {tAccess("retry")}
            </Button>
          }
        />
      </OrgPageContainer>
    );
  }

  return (
    <EventProfileProvider event={event}>
      <EventHeader event={event} />
      <EventStatusNotices event={event} />
      <EventTabs event={event} />
      <OrgPageContainer>{children}</OrgPageContainer>
    </EventProfileProvider>
  );
}

/** Static placeholder in the shape of the event header and tab row. */
export function EventProfileSkeleton({ label }: { label: string }) {
  return (
    <div role="status">
      <span className="sr-only">{label}</span>
      <div className="bg-surface">
        <Container width="workspace" className="flex items-start gap-lg py-lg md:py-xl">
          <SkeletonBlock className="h-4xl w-4xl shrink-0" />
          <div className="flex flex-1 flex-col gap-sm">
            <SkeletonBlock className="h-2xl w-2/3" />
            <SkeletonBlock className="h-xl w-4xl" />
            <SkeletonBlock className="h-lg w-1/2" />
          </div>
        </Container>
      </div>
      <div className="mt-lg border-b border-border bg-surface">
        <Container width="workspace" className="flex h-tap-min items-center gap-xl">
          <SkeletonBlock className="h-lg w-4xl" />
          <SkeletonBlock className="h-lg w-4xl" />
          <SkeletonBlock className="h-lg w-4xl" />
        </Container>
      </div>
    </div>
  );
}
