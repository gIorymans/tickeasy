"use client";

import { useTranslations } from "next-intl";
import { useParams, useSearchParams } from "next/navigation";
import { Container } from "@/components/layout/container";
import { formatDisplayCode } from "@/lib/format/display-code";
import { Button } from "@/components/ui/button";
import { OutcomeMessage } from "@/components/feedback/outcome-message";
import { ButtonLink } from "@/components/ui/button-link";
import { bookingTicketsPath, eventDetailPath, ROUTES, WAITING_ROOM_EVENT_PARAM } from "@/config/routes";
import { useWaitingRoom, type WaitingRoom } from "@/hooks/use-waiting-room";
import { useWaitingRoomAnnouncement } from "@/hooks/use-waiting-room-announcement";
import { useWaitingRoomEvent } from "@/hooks/use-waiting-room-event";
import { ConnectionNotice, ConnectionPill, SalesPausedNotice } from "./connection-notice";
import { PreQueueCountdown } from "./pre-queue-countdown";
import { QueuePosition } from "./queue-position";
import { WaitingRoomHeader } from "./waiting-room-header";
import { WaitingRoomSkeleton } from "./waiting-room-skeleton";

const PRIMARY_ACTION_CLASS = "w-full sm:w-auto";

/** Back to the event when it is known, otherwise home. */
function LeaveLink({ eventSlug, variant }: { eventSlug: string | null; variant: "primary" | "tertiary" }) {
  const t = useTranslations("WaitingRoom");
  return (
    <ButtonLink
      href={eventSlug ? eventDetailPath(eventSlug) : ROUTES.home}
      variant={variant}
      className={variant === "primary" ? PRIMARY_ACTION_CLASS : "self-start"}
    >
      {eventSlug ? t("backToEvent") : t("backHome")}
    </ButtonLink>
  );
}

/** Body of the screen for the current state, below the event header. */
function WaitingRoomBody({
  room,
  sessionId,
  eventSlug,
  hasHeader,
}: {
  room: WaitingRoom;
  sessionId: string;
  eventSlug: string | null;
  /** The event header holds the page `h1`, so outcomes use `h2` below it. */
  hasHeader: boolean;
}) {
  const t = useTranslations("WaitingRoom");
  const { view, isRefreshing, retry, takeOver } = room;
  const headingLevel = hasHeader ? 2 : 1;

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
    case "preQueue":
      return (
        <>
          <ConnectionNotice connection={view.connection} />
          <PreQueueCountdown entry={view.entry} />
        </>
      );
    case "waiting":
      return (
        <>
          <ConnectionNotice connection={view.connection} />
          {view.entry.salesPaused && <SalesPausedNotice />}
          <QueuePosition entry={view.entry} />
        </>
      );
    case "admitted":
      return (
        <OutcomeMessage
          headingLevel={headingLevel}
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
      const status = view.entry.status === "CANCELLED" ? "CANCELLED" : "SOLD_OUT";
      return (
        <OutcomeMessage
          headingLevel={headingLevel}
          title={t(`closed.${status}.title`)}
          body={t(`closed.${status}.body`)}
          actions={<LeaveLink eventSlug={eventSlug} variant="primary" />}
        />
      );
    }
    case "otherTab":
      return (
        <OutcomeMessage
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
        <OutcomeMessage
          headingLevel={headingLevel}
          title={t("lost.title")}
          body={t("lost.body")}
          actions={
            <>
              <Button onClick={retry} disabled={isRefreshing} className={PRIMARY_ACTION_CLASS}>
                {isRefreshing ? t("lost.rejoining") : t("lost.rejoin")}
              </Button>
              <LeaveLink eventSlug={eventSlug} variant="tertiary" />
            </>
          }
        />
      );
    case "failed":
      return (
        <OutcomeMessage
          headingLevel={headingLevel}
          title={t("failed.title")}
          body={t("failed.body")}
          actions={
            <>
              <Button onClick={retry} disabled={isRefreshing} className={PRIMARY_ACTION_CLASS}>
                {isRefreshing ? t("failed.retrying") : t("failed.retry")}
              </Button>
              <LeaveLink eventSlug={eventSlug} variant="tertiary" />
            </>
          }
        />
      );
    case "notOpen":
      return (
        <OutcomeMessage
          headingLevel={headingLevel}
          title={t("notOpen.title")}
          body={t("notOpen.body")}
          actions={<LeaveLink eventSlug={eventSlug} variant="primary" />}
        />
      );
    case "notFound":
      return (
        <OutcomeMessage
          headingLevel={1}
          title={t("notFound.title")}
          body={t("notFound.body")}
          actions={<LeaveLink eventSlug={null} variant="primary" />}
        />
      );
  }
}

function isLoadingView(room: WaitingRoom): boolean {
  return room.view.kind === "checking" || room.view.kind === "joining";
}

/**
 * Virtual waiting room (TASK 06): a centred card with the event, the queue status, the progress
 * and the position and estimated wait, with the connection state above it and the entry id below
 * for support. Reads the session from the URL, so it renders inside a `<Suspense>` boundary.
 */
export function WaitingRoomScreen() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const eventSlug = useSearchParams().get(WAITING_ROOM_EVENT_PARAM);
  const t = useTranslations("WaitingRoom");
  const room = useWaitingRoom(sessionId);
  const event = useWaitingRoomEvent(eventSlug, sessionId);
  const announcement = useWaitingRoomAnnouncement(room.view, room.updatedAt);
  // A not-found session has no event to show.
  const header = event && room.view.kind !== "notFound" ? event : null;
  const queuedView = room.view.kind === "waiting" || room.view.kind === "preQueue" ? room.view : null;
  const entryId = queuedView?.entry.id ?? null;

  return (
    <Container className="py-2xl md:py-3xl">
      <div className="mx-auto flex w-full max-w-[36rem] flex-col gap-4">
        {queuedView && (
          <div className="flex justify-end">
            <ConnectionPill connection={queuedView.connection} />
          </div>
        )}
        <div className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-xl shadow-slate-200/50 sm:p-8">
          {header ? (
            <WaitingRoomHeader event={header} />
          ) : (
            !isLoadingView(room) && <p className="mb-4 text-label-md text-ink-muted">{t("eyebrow")}</p>
          )}
          <WaitingRoomBody room={room} sessionId={sessionId} eventSlug={eventSlug} hasHeader={header !== null} />
        </div>
        {entryId && (
          <p className="text-center text-xs text-slate-400">
            {t("entryIdLabel")}{" "}
            <code className="rounded bg-slate-200 px-2 py-0.5 font-mono break-all text-slate-600">
              {formatDisplayCode("entry", entryId)}
            </code>
          </p>
        )}
        <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
          {announcement}
        </p>
      </div>
    </Container>
  );
}
