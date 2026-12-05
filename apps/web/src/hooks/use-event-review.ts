"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@/i18n/navigation";
import { orgEventPath, ORG_ROUTES } from "@/config/org-routes";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import {
  cancelEventSubmission,
  fetchCurrentEventSubmission,
  removeEventReviewDraft,
  submitEventReview,
  submitEventSubmission,
} from "@/services/event-review-service";
import { QUERY_KEYS } from "./query-keys";
import { isApiError } from "@/lib/api/api-error";
import type { EventSubmissionResponseDto } from "@/types/catalog";

/** Serializes lifecycle actions and drains autosave before leaving the creator. */
export function useEventReview(
  eventId: string,
  finish: (action: () => Promise<void>) => Promise<void>,
  getValues: () => EventDraftValues,
) {
  const [action, setAction] = useState<"submit" | "delete" | null>(null);
  const [error, setError] = useState<"submit" | "delete" | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [cause, setCause] = useState<unknown>(null);
  const active = useRef(false);
  const submissionId = useRef<string | null>(null);
  const router = useRouter();
  const client = useQueryClient();
  const mutation = useMutation({
    mutationKey: ["org", "event-review", eventId],
    mutationFn: (operation: () => Promise<void>) => operation(),
  });
  const run = async (kind: "submit" | "delete") => {
    if (active.current) return;
    active.current = true;
    setAction(kind);
    setError(null);
    try {
      let destination = ORG_ROUTES.events as string;
      await finish(() =>
        mutation.mutateAsync(async () => {
          if (kind === "delete") {
            await removeEventReviewDraft(eventId);
          } else {
            submissionId.current ??=
              eventId === "new" ? crypto.randomUUID().replaceAll("-", "").slice(0, 24) : eventId;
            const response = await submitEventReview(eventId, submissionId.current, structuredClone(getValues()));
            destination = orgEventPath(response.data.id);
          }
        }),
      );
      await client.invalidateQueries({ queryKey: QUERY_KEYS.org });
      router.replace(destination);
    } catch (failure) {
      if (isApiError(failure) && failure.code === "CATALOG_ORGANIZATION_SUSPENDED") {
        await client.invalidateQueries({ queryKey: QUERY_KEYS.orgMembership });
      }
      setCause(failure);
      setError(kind);
      active.current = false;
      setAction(null);
    }
  };
  return {
    action,
    error,
    cause,
    deleteOpen,
    setDeleteOpen,
    submit: () => run("submit"),
    remove: () => run("delete"),
  };
}

/** Queries the current approval submission status and audit trail for an organization event. */
export function useCurrentEventSubmission(eventId: string | null | undefined, enabled = true) {
  return useQuery<EventSubmissionResponseDto>({
    queryKey: eventId ? QUERY_KEYS.orgEventSubmission(eventId) : ["org", "events", "null", "submissions", "current"],
    queryFn: ({ signal }) => fetchCurrentEventSubmission(eventId!, signal),
    enabled: Boolean(eventId && eventId !== "new" && enabled),
  });
}

/** Hook alias matching useEventSubmission naming convention. */
export const useEventSubmission = useCurrentEventSubmission;

/** Mutation hook for BTC to send event for approval. */
export function useSubmitEventSubmission(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ["org", "events", eventId, "submissions", "submit"],
    mutationFn: () => submitEventSubmission(eventId),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: QUERY_KEYS.org });
      await client.invalidateQueries({ queryKey: QUERY_KEYS.orgEventSubmissionsPrefix(eventId) });
    },
  });
}

/** Mutation hook for BTC to cancel a pending submission. */
export function useCancelEventSubmission(eventId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationKey: ["org", "events", eventId, "submissions", "cancel"],
    mutationFn: () => cancelEventSubmission(eventId),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: QUERY_KEYS.org });
      await client.invalidateQueries({ queryKey: QUERY_KEYS.orgEventSubmissionsPrefix(eventId) });
    },
  });
}
