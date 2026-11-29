"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Users } from "lucide-react";
import { useTranslations } from "next-intl";
import { adminButtonVariants } from "@/components/admin/ui/admin-button-variants";
import { AdminDateTime } from "@/components/admin/ui/admin-cells";
import { isApiError } from "@/lib/api/api-error";
import { cn } from "@/lib/cn";
import { QUERY_KEYS } from "@/hooks/query-keys";
import { getWaitingRoomState, setWaitingRoomMode } from "@/services/waiting-room-service";
import type { WaitingRoomMode } from "@/types/waiting-room";

const MODES: readonly WaitingRoomMode[] = ["AUTO", "ON", "OFF"];

/** Gateway code when the account has no PLATFORM_ADMIN role. */
const ADMIN_REQUIRED = "ERR_WAITING_ROOM_ADMIN_REQUIRED";

interface WaitingRoomSession {
  id: string;
  session_no: number;
  starts_at: string;
}

/**
 * Manual waiting room switch per session of an approved event (ticket-reservation-flow.md 2.1). Each
 * row reads the mode stored on the gateway, so a mode chosen before the sale opens shows the same
 * once the event is on sale.
 */
export function WaitingRoomSection({ sessions }: { sessions: readonly WaitingRoomSession[] }) {
  const t = useTranslations("AdminEventReviewDetail.waitingRoom");
  return (
    <section className="rounded-admin-md border border-admin-border bg-admin-surface p-admin-lg">
      <h2 className="mb-admin-xs flex items-center gap-2 text-admin-title-md text-admin-ink">
        <Users size={20} className="text-admin-info" />
        {t("title")}
      </h2>
      <p className="mb-admin-md text-admin-body-sm text-admin-ink-muted">{t("description")}</p>
      <ul className="divide-y divide-admin-border rounded-admin-sm border border-admin-border">
        {sessions.map((session) => (
          <WaitingRoomRow key={session.id} session={session} />
        ))}
      </ul>
    </section>
  );
}

function WaitingRoomRow({ session }: { session: WaitingRoomSession }) {
  const t = useTranslations("AdminEventReviewDetail.waitingRoom");
  const tSessions = useTranslations("AdminEventReviewDetail.sessions");
  const queryClient = useQueryClient();
  const queryKey = QUERY_KEYS.adminWaitingRoom(session.id);
  const current = useQuery({ queryKey, queryFn: ({ signal }) => getWaitingRoomState(session.id, signal), retry: false });
  const mutation = useMutation({
    mutationFn: (mode: WaitingRoomMode) => setWaitingRoomMode(session.id, mode),
    onSuccess: (state) => queryClient.setQueryData(queryKey, state),
  });
  const state = current.data;
  const statusId = `waiting-room-status-${session.id}`;
  const failure = mutation.error ?? current.error;
  const forbidden = isApiError(failure) && failure.code === ADMIN_REQUIRED;

  let status: string;
  if (mutation.isPending) status = t("saving");
  else if (mutation.isError) status = forbidden ? t("forbidden") : t("error");
  else if (current.isPending) status = t("loading");
  else if (current.isError) status = forbidden ? t("forbidden") : t("loadError");
  else if (state) {
    const live = state.enabled ? t("queueing", { count: state.queueLength }) : t("open");
    status = `${t(`current.${state.mode}`)} · ${live}`;
  } else status = t("loading");

  return (
    <li className="flex flex-col gap-admin-sm px-admin-md py-admin-md md:flex-row md:items-center md:justify-between">
      <div className="flex min-w-0 flex-col gap-admin-xs">
        <span className="font-medium text-admin-ink">
          {tSessions("sessionNo", { no: session.session_no })} · <AdminDateTime value={session.starts_at} />
        </span>
        <p
          id={statusId}
          aria-live="polite"
          className={cn("text-admin-body-sm", mutation.isError || current.isError ? "text-admin-danger" : "text-admin-ink-muted")}
        >
          {status}
        </p>
      </div>
      <div role="group" aria-label={t("label")} aria-describedby={statusId} className="flex flex-wrap gap-admin-xs">
        {MODES.map((mode) => {
          const selected = state?.mode === mode;
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={selected}
              disabled={mutation.isPending || current.isPending}
              onClick={() => mutation.mutate(mode)}
              className={adminButtonVariants({ variant: selected ? "primary" : "secondary" })}
            >
              {t(`modes.${mode}`)}
            </button>
          );
        })}
      </div>
    </li>
  );
}
