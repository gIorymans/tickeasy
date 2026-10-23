"use client";

import { useTranslations } from "next-intl";
import { ButtonLink } from "@/components/ui/button-link";
import { orgEventEditorPath } from "@/config/org-routes";
import { eventDetailPath } from "@/config/routes";
import { getEventPrimaryAction } from "@/lib/organization/event-state";
import type { OrgEvent } from "@/types/organization";
import { useOrgWorkspace } from "../org-workspace-context";
import { DisabledReasonButton } from "../ui/disabled-reason-button";
import { SalesStateAction } from "../event-operations/sales-state-action";

/**
 * The one main action of the event header for its state (ORGANIZATION_DESIGN.md, event header):
 * draft "Gửi duyệt", rejected "Sửa và gửi lại", on sale "Tạm dừng bán" plus "Xem trang sự kiện",
 * paused "Mở bán lại". A suspended organization cannot submit or resume (business rule 3.6), so
 * those buttons stay visible but disabled with the reason.
 */
export function EventPrimaryAction({ event }: { event: OrgEvent }) {
  const t = useTranslations("EventProfile");
  const { can, isSuspended } = useOrgWorkspace();
  const kind = getEventPrimaryAction(event.state);

  if (kind === "submit" || kind === "resubmit") {
    if (!can("createEvents")) return null;
    const label = t(`action.${kind}`);
    if (isSuspended) {
      return <DisabledReasonButton label={label} reason={t("blocked.suspendedSubmit")} />;
    }
    return (
      <ButtonLink href={orgEventEditorPath(event.id)} size="compact" className="self-start">
        {label}
      </ButtonLink>
    );
  }

  if (kind === "pause") {
    if (!can("pauseSales")) return null;
    return (
      <div className="flex flex-wrap items-center gap-md">
        <SalesStateAction eventId={event.id} paused={false} />
        <ButtonLink href={eventDetailPath(event.slug)} variant="tertiary">
          {t("action.viewPublicPage")}
        </ButtonLink>
      </div>
    );
  }

  if (kind === "resume") {
    if (!can("pauseSales")) return null;
    return isSuspended ? (
      <DisabledReasonButton
        label={t("action.resume")}
        reason={t("blocked.suspendedResume")}
      />
    ) : <SalesStateAction eventId={event.id} paused />;
  }

  return null;
}
