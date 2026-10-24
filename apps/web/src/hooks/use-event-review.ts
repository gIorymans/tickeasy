"use client";

import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@/i18n/navigation";
import { orgEventPath, ORG_ROUTES } from "@/config/org-routes";
import type { EventDraftValues } from "@/lib/organization/event-draft";
import { removeEventReviewDraft, submitEventReview } from "@/services/event-review-service";
import { QUERY_KEYS } from "./query-keys";
import { isApiError } from "@/lib/api/api-error";

/** Serializes lifecycle actions and drains autosave before leaving the creator. */
export function useEventReview(eventId: string, finish: (action: () => Promise<void>) => Promise<void>, getValues: () => EventDraftValues) {
  const [action, setAction] = useState<"submit" | "delete" | null>(null);
  const [error, setError] = useState<"submit" | "delete" | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const active = useRef(false);
  const submissionId = useRef<string | null>(null);
  const router = useRouter();
  const client = useQueryClient();
  const mutation = useMutation({ mutationKey: ["org", "event-review", eventId], mutationFn: (operation: () => Promise<void>) => operation() });
  const run = async (kind: "submit" | "delete", cap?: number) => {
    if (active.current) return;
    active.current = true; setAction(kind); setError(null);
    try {
      let destination = ORG_ROUTES.events as string;
      await finish(() => mutation.mutateAsync(async () => {
        if (kind === "delete") await removeEventReviewDraft(eventId);
        else {
          submissionId.current ??= eventId === "new" ? crypto.randomUUID().replaceAll("-", "").slice(0, 24) : eventId;
          const response = await submitEventReview(eventId, submissionId.current, structuredClone(getValues()), cap!);
          destination = orgEventPath(response.data.id);
        }
      }));
      await client.invalidateQueries({ queryKey: QUERY_KEYS.org });
      router.replace(destination);
    } catch (failure) {
      if (isApiError(failure) && failure.code === "ORG_SUSPENDED") await client.invalidateQueries({ queryKey: QUERY_KEYS.orgMembership });
      setError(kind); active.current = false; setAction(null);
    }
  };
  return { action, error, deleteOpen, setDeleteOpen, submit: (cap: number) => run("submit", cap), remove: () => run("delete") };
}
