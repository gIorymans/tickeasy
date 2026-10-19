"use client";

import { useTranslations } from "next-intl";
import { useParams } from "next/navigation";
import { Container } from "@/components/layout/container";
import { Button } from "@/components/ui/button";
import { ButtonLink } from "@/components/ui/button-link";
import { bookingTicketsPath, eventDetailPath, ROUTES } from "@/config/routes";
import { useWaitingRoom, type WaitingRoom } from "@/hooks/use-waiting-room";
import { useWaitingRoomAnnouncement } from "@/hooks/use-waiting-room-announcement";
import type { WaitingRoomEntry } from "@/types/waiting-room";
import { ConnectionNotice } from "./connection-notice";
import { QueuePosition } from "./queue-position";
import { WaitingRoomHeader } from "./waiting-room-header";
import { WaitingRoomMessage } from "./waiting-room-message";
import { WaitingRoomSkeleton } from "./waiting-room-skeleton";

const PRIMARY_ACTION_CLASS = "w-full sm:w-auto";

/** Back to the event when it is known, otherwise home. */
function LeaveLink({ entry, variant }: { entry: WaitingRoomEntry | null; variant: "primary" | "tertiary" }) {
  const t = useTranslations("WaitingRoom");
  return (
    <ButtonLink
      href={entry ? eventDetailPath(entry.event.slug) : ROUTES.home}
      variant={variant}
      className={variant === "primary" ? PRIMARY_ACTION_CLASS : "self-start"}
    >
      {entry ? t("backToEvent") : t("backHome")}
    </ButtonLink>
  );
}

/** Body of the screen for the current state, below the event header. */
function WaitingRoomBody({ room, sessionId }: { room: WaitingRoom; sessionId: string }) {
  const t = useTranslations("WaitingRoom");
  const { view, entry, isRefreshing, retry, takeOver } = room;
  const headingLevel = entry ? 2 : 1;

  switch (view.kind) {
    case "checking":
      return <WaitingRoomSkeleton />;
    case "joining":
      return (
        <>
          {view.isReconnecting && (
            <p className="bg-info-surface p-lg text-body-sm text-ink">{t("joiningRetry")}</p>
          )}
          <WaitingRoomSkeleton />
        </>
      );
    case "waiting":
      return (
        <>
          <ConnectionNotice connection={view.connection} />
          <QueuePosition entry={view.entry} />
        </>
      );
    case "admitted":
      return (
        <WaitingRoomMessage
          headingLevel={2}
          title={t("admitted.title")}
          body={t("admitted.body")}
          actions={
            // Fallback while the automatic redirect to step 1 is in flight.
            <ButtonLink href={bookingTicketsPath(sessionId)} replace className={PRIMARY_ACTION_CLASS}>
              {t("admitted.continue")}
            </ButtonLink>
          }
        />
      );
    case "closed": {
      const status = view.entry.status === "SALE_PAUSED" ? "SALE_PAUSED" : "SOLD_OUT";
      return (
        <WaitingRoomMessage
          headingLevel={2}
          tone={status === "SALE_PAUSED" ? "warning" : "neutral"}
          title={t(`closed.${status}.title`)}
          body={t(`closed.${status}.body`)}
          actions={<LeaveLink entry={view.entry} variant="primary" />}
        />
      );
    }
    case "otherTab":
      return (
        <WaitingRoomMessage
          headingLevel={headingLevel}
          title={t("otherTab.title")}
          body={t("otherTab.body")}
          actions={
            <Button onClick={takeOver} className={PRIMARY_ACTION_CLASS}>
              {t("otherTab.takeOver")}
            </Button>
          }
        />
      );
    case "lost":
      return (
        <WaitingRoomMessage
          headingLevel={headingLevel}
          title={t("lost.title")}
          body={t("lost.body")}
          actions={
            <>
              <Button onClick={retry} disabled={isRefreshing} className={PRIMARY_ACTION_CLASS}>
                {isRefreshing ? t("lost.rejoining") : t("lost.rejoin")}
              </Button>
              <LeaveLink entry={entry} variant="tertiary" />
            </>
          }
        />
      );
    case "failed":
      return (
        <WaitingRoomMessage
          headingLevel={headingLevel}
          title={t("failed.title")}
          body={t("failed.body")}
          actions={
            <>
              <Button onClick={retry} disabled={isRefreshing} className={PRIMARY_ACTION_CLASS}>
                {isRefreshing ? t("failed.retrying") : t("failed.retry")}
              </Button>
              <LeaveLink entry={entry} variant="tertiary" />
            </>
          }
        />
      );
    case "notFound":
      return (
        <WaitingRoomMessage
          headingLevel={1}
          title={t("notFound.title")}
          body={t("notFound.body")}
          actions={<LeaveLink entry={null} variant="primary" />}
        />
      );
  }
}

function isLoadingView(room: WaitingRoom): boolean {
  return room.view.kind === "checking" || room.view.kind === "joining";
}

/**
 * Virtual waiting room (TASK 06): one narrow column with the event and session, the place in
 * the queue, the estimated wait and the instruction not to reload (DESIGN.md Layout).
 * Reads the session from the URL, so it renders inside a `<Suspense>` boundary.
 */
export function WaitingRoomScreen() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const t = useTranslations("WaitingRoom");
  const room = useWaitingRoom(sessionId);
  const announcement = useWaitingRoomAnnouncement(room.view, room.updatedAt);
  // The header needs the entry; a not-found session has no event to show.
  const header = room.entry && room.view.kind !== "notFound" ? room.entry : null;

  return (
    <Container className="py-2xl md:py-3xl">
      <div className="mx-auto flex w-full max-w-reading-max flex-col gap-xl">
        {header ? (
          <WaitingRoomHeader entry={header} />
        ) : (
          !isLoadingView(room) && <p className="-mb-md text-label-md text-ink-muted">{t("eyebrow")}</p>
        )}
        <WaitingRoomBody room={room} sessionId={sessionId} />
        <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {announcement}
        </p>
      </div>
    </Container>
  );
}
