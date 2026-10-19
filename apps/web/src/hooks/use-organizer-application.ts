"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import type { AppLocale } from "@/i18n/routing";
import {
  confirmPhoneVerificationCode,
  fetchApplication,
  fetchBanks,
  fetchOrganizerContract,
  saveApplicationDraft,
  sendPhoneVerificationCode,
  startNewApplication,
  submitApplication,
} from "@/services/organizer-application-service";
import type { ApplicationForm, OrganizerApplication } from "@/types/organizer-application";
import { retryOnServerError } from "./use-org-membership";
import { QUERY_KEYS } from "./query-keys";

/** Latest organizer application of the signed-in account; `data` is null when there is none. */
export function useOrganizerApplication() {
  return useQuery({
    queryKey: QUERY_KEYS.organizerApplication,
    queryFn: ({ signal }) => fetchApplication(signal),
    retry: retryOnServerError,
  });
}

export function useBanks() {
  return useQuery({
    queryKey: QUERY_KEYS.banks,
    queryFn: ({ signal }) => fetchBanks(signal),
    staleTime: Infinity,
    retry: retryOnServerError,
  });
}

export function useOrganizerContract() {
  const locale = useLocale() as AppLocale;
  return useQuery({
    queryKey: QUERY_KEYS.organizerContract(locale),
    queryFn: ({ signal }) => fetchOrganizerContract(locale, signal),
    staleTime: Infinity,
    retry: retryOnServerError,
  });
}

function useStoreApplication() {
  const queryClient = useQueryClient();
  return useCallback(
    (application: OrganizerApplication) =>
      queryClient.setQueryData(QUERY_KEYS.organizerApplication, application),
    [queryClient],
  );
}

export function useSubmitApplication() {
  const storeApplication = useStoreApplication();
  return useMutation({ mutationFn: submitApplication, onSuccess: storeApplication });
}

export function useStartNewApplication() {
  const storeApplication = useStoreApplication();
  return useMutation({ mutationFn: startNewApplication, onSuccess: storeApplication });
}

const AUTOSAVE_DELAY_MS = 600;

export type AutosaveState =
  | { status: "idle" }
  | { status: "saving" }
  | { status: "saved"; savedAt: string }
  | { status: "failed" };

/**
 * Saves the draft shortly after the applicant leaves a field. Saves never overlap: a request made
 * while one is in flight runs once that one settles, with the values of that moment.
 * The status shows saves of this visit only, so an old draft never reads "saved at" a time of
 * another day.
 * @param getValues reads the current form values when the save actually runs
 */
export function useApplicationAutosave(getValues: () => ApplicationForm) {
  const storeApplication = useStoreApplication();
  const [state, setState] = useState<AutosaveState>({ status: "idle" });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlight = useRef<Promise<unknown> | null>(null);
  const queued = useRef(false);

  const run = useCallback((): Promise<unknown> => {
    if (inFlight.current) {
      queued.current = true;
      return inFlight.current;
    }
    const request = (async () => {
      // A field left during a save is saved by one more round with the latest values.
      do {
        queued.current = false;
        setState({ status: "saving" });
        const application = await saveApplicationDraft(getValues());
        storeApplication(application);
        setState({ status: "saved", savedAt: application.updatedAt });
      } while (queued.current);
    })()
      .catch((error: unknown) => {
        setState({ status: "failed" });
        throw error;
      })
      .finally(() => {
        inFlight.current = null;
      });
    inFlight.current = request;
    return request;
  }, [getValues, storeApplication]);

  const schedule = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      timer.current = null;
      void run().catch(() => undefined);
    }, AUTOSAVE_DELAY_MS);
  }, [run]);

  /** Saves right away, e.g. before changing step; resolves once the values are stored. */
  const saveNow = useCallback(() => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
    return run();
  }, [run]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return { state, schedule, saveNow };
}

/** Sends the SMS code to the phone being verified; resolves with the seconds before a resend. */
export function useSendPhoneCode() {
  return useMutation({ mutationFn: sendPhoneVerificationCode });
}

/** Confirms the SMS code; the gateway records the phone as verified on the application. */
export function useConfirmPhoneCode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ phone, code }: { phone: string; code: string }) => confirmPhoneVerificationCode(phone, code),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: QUERY_KEYS.organizerApplication }),
  });
}
