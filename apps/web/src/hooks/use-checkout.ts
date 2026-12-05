"use client";

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useLocale } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { API_ERROR_CODES, isApiError, type ApiError } from "@/lib/api/api-error";
import { getSessionEndReason } from "@/lib/auth/session-end-reason";
import { applyVoucher, fetchCheckout, removeVoucher, saveRecipient, updateProfileContact } from "@/services/checkout-service";
import type {
  Checkout,
  CheckoutPricing,
  Recipient,
  RecipientField,
  RecipientInvalidDetailDto,
  VoucherWindowDetailDto,
} from "@/types/checkout";
import { QUERY_KEYS } from "./query-keys";
import { isTransientBookingError } from "./use-session-booking";

/** `details[0]` of a voucher refusal: the window and minimum of the voucher, when sent. */
function voucherWindowOf(error: ApiError): VoucherWindowDetailDto {
  const [detail] = error.details;
  return typeof detail === "object" && detail !== null ? (detail as VoucherWindowDetailDto) : {};
}

/**
 * The hold is gone on the gateway (expired, or released in another tab): re-check it, so the
 * booking frame replaces the page with "Phiên giữ chỗ đã kết thúc".
 */
function recheckHoldIfGone(queryClient: QueryClient, error: unknown, reservationId: string): boolean {
  if (!(isApiError(error) && error.code === API_ERROR_CODES.reservationNotFound)) return false;
  void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.reservation(reservationId) });
  return true;
}

/**
 * Step 2 and 3 data of the current hold, priced by the gateway.
 * @param reservationId hold of this tab
 * @param refetchOnMount `"always"` on step 3, so the final summary is read again from the gateway
 *   rather than shown from what step 2 cached
 */
export function useCheckout(reservationId: string, refetchOnMount: boolean | "always" = true) {
  const locale = useLocale();
  const queryClient = useQueryClient();

  return useQuery({
    queryKey: QUERY_KEYS.checkout(reservationId, locale),
    queryFn: async ({ signal }) => {
      try {
        return await fetchCheckout({ reservationId, locale, signal });
      } catch (error) {
        recheckHoldIfGone(queryClient, error, reservationId);
        throw error;
      }
    },
    retry: (failureCount, error) => isTransientBookingError(error) && failureCount < 2,
    refetchOnMount,
  });
}

/** Why a voucher was refused, with what the message needs. */
export type VoucherFailure =
  | { kind: "notFound" }
  | { kind: "codeInvalid" }
  | { kind: "paused" }
  | { kind: "eventNotApplicable" }
  | { kind: "notStarted"; validFrom: string | null }
  | { kind: "expired"; validUntil: string | null }
  | { kind: "exhausted" }
  | { kind: "alreadyUsed" }
  | { kind: "minOrder"; minOrderAmount: number | null }
  | { kind: "classNotEligible" }
  | { kind: "notCombinable" }
  | { kind: "freeOrder" }
  | { kind: "network" }
  | { kind: "unknown"; error?: unknown };

function toVoucherFailure(error: unknown): VoucherFailure {
  if (!isApiError(error)) return { kind: "unknown" };
  switch (error.code) {
    case API_ERROR_CODES.voucherNotFound:
      return { kind: "notFound" };
    case API_ERROR_CODES.voucherCodeInvalid:
      return { kind: "codeInvalid" };
    case API_ERROR_CODES.voucherPaused:
      return { kind: "paused" };
    case API_ERROR_CODES.voucherEventNotApplicable:
      return { kind: "eventNotApplicable" };
    case API_ERROR_CODES.voucherNotStarted:
      return { kind: "notStarted", validFrom: voucherWindowOf(error).validFrom ?? null };
    case API_ERROR_CODES.voucherExpired:
      return { kind: "expired", validUntil: voucherWindowOf(error).validUntil ?? null };
    case API_ERROR_CODES.voucherUsageExhausted:
      return { kind: "exhausted" };
    case API_ERROR_CODES.voucherAlreadyUsed:
      return { kind: "alreadyUsed" };
    case API_ERROR_CODES.voucherMinOrderNotMet:
      return {
        kind: "minOrder",
        minOrderAmount: voucherWindowOf(error).minOrderAmount ?? null,
      };
    case API_ERROR_CODES.voucherClassNotEligible:
      return { kind: "classNotEligible" };
    case API_ERROR_CODES.voucherNotCombinable:
      return { kind: "notCombinable" };
    case API_ERROR_CODES.freeOrderUnsupported:
      return { kind: "freeOrder" };
    case API_ERROR_CODES.network:
      return { kind: "network" };
    default:
      return { kind: "unknown", error };
  }
}

export interface VoucherState {
  apply: (code: string) => void;
  remove: () => void;
  isApplying: boolean;
  isRemoving: boolean;
  /** Refusal of the last code tried; cleared when the buyer edits the code. */
  failure: VoucherFailure | null;
  /** Code the failure belongs to. */
  failedCode: string | null;
  removeFailed: boolean;
  removeError: unknown;
  dismissFailure: () => void;
}

/**
 * Applies or removes the order's single voucher. The gateway answers the new totals, which replace
 * the cached checkout pricing; the client never recomputes them.
 * @param reservationId hold of this tab
 */
export function useVoucher(reservationId: string): VoucherState {
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<{ code: string; failure: VoucherFailure } | null>(null);

  const setPricing = (pricing: CheckoutPricing) =>
    queryClient.setQueryData<Checkout>(QUERY_KEYS.checkout(reservationId, locale), (current) =>
      current ? { ...current, pricing } : current,
    );

  const applyMutation = useMutation({
    mutationFn: (code: string) => applyVoucher(reservationId, code),
    onSuccess: (pricing) => {
      setFailure(null);
      setPricing(pricing);
    },
    onError: (error, code) => {
      if (getSessionEndReason(error) || recheckHoldIfGone(queryClient, error, reservationId)) return;
      setFailure({ code, failure: toVoucherFailure(error) });
    },
  });

  const removeMutation = useMutation({
    mutationFn: () => removeVoucher(reservationId),
    onSuccess: setPricing,
    onError: (error) => {
      recheckHoldIfGone(queryClient, error, reservationId);
    },
  });

  const isBusy = applyMutation.isPending || removeMutation.isPending;
  return {
    apply: (code: string) => {
      if (isBusy) return;
      setFailure(null);
      removeMutation.reset();
      applyMutation.mutate(code);
    },
    remove: () => {
      if (isBusy) return;
      setFailure(null);
      removeMutation.mutate();
    },
    isApplying: applyMutation.isPending,
    isRemoving: removeMutation.isPending,
    failure: failure?.failure ?? null,
    failedCode: failure?.code ?? null,
    removeFailed: removeMutation.isError,
    removeError: removeMutation.error,
    dismissFailure: () => setFailure(null),
  };
}

/** Bad fields a refused recipient names: in `details`, or in the error code itself. */
function recipientFieldsOf(error: ApiError): RecipientField[] {
  const byCode: Partial<Record<string, RecipientField>> = {
    [API_ERROR_CODES.recipientNameInvalid]: "full_name",
    [API_ERROR_CODES.recipientEmailInvalid]: "email",
    [API_ERROR_CODES.recipientPhoneInvalid]: "phone",
    [API_ERROR_CODES.recipientIdentityInvalid]: "id_card_number",
    [API_ERROR_CODES.recipientIdentityRequired]: "id_card_number",
  };
  const fromCode = byCode[error.code];
  if (fromCode) return [fromCode];
  if (error.code !== API_ERROR_CODES.recipientInvalid) return [];
  return error.details
    .filter(
      (detail): detail is RecipientInvalidDetailDto => typeof detail === "object" && detail !== null && "field" in detail,
    )
    .map((detail) => detail.field);
}

/** Why "Tiếp tục" did not move on to step 3. */
export type ContinueFailure =
  /** The gateway rejected these fields' format. */
  | { kind: "invalid"; fields: RecipientField[] }
  /** The recipient was saved, but the profile could not be updated. */
  | { kind: "profile" }
  | { kind: "network" }
  | { kind: "unknown"; error?: unknown };

interface ContinueInput {
  recipient: Recipient;
  updateProfile: boolean;
}

/**
 * "Tiếp tục": saves the recipient on the hold, then, when asked, copies the name and phone into the
 * profile. A failed profile update keeps the buyer on step 2 with the reason; pressing again saves
 * the recipient again (idempotent) and retries the profile.
 * @param reservationId hold of this tab
 * @param onDone opens step 3
 */
export function useContinueToPayment(reservationId: string, onDone: () => void) {
  const queryClient = useQueryClient();
  const [failure, setFailure] = useState<ContinueFailure | null>(null);

  // Which call failed, read by `onError`; errors are rethrown untouched so the session-end watcher
  // still sees an ended session.
  const stageRef = useRef<"recipient" | "profile">("recipient");

  const mutation = useMutation({
    mutationFn: async ({ recipient, updateProfile }: ContinueInput) => {
      stageRef.current = "recipient";
      const saved = await saveRecipient(reservationId, recipient);
      // Step 3 shows the recipient saved on the hold, whatever the UI language of the cached copy.
      queryClient.setQueriesData<Checkout>({ queryKey: QUERY_KEYS.checkoutOf(reservationId) }, (current) =>
        current ? { ...current, recipient: saved } : current,
      );
      if (!updateProfile) return;
      stageRef.current = "profile";
      await updateProfileContact({ fullName: recipient.fullName, phone: recipient.phone });
      void queryClient.invalidateQueries({ queryKey: QUERY_KEYS.session });
    },
    onSuccess: onDone,
    onError: (error) => {
      if (getSessionEndReason(error) || recheckHoldIfGone(queryClient, error, reservationId)) return;
      if (stageRef.current === "profile") {
        setFailure({ kind: "profile" });
        return;
      }
      if (isApiError(error)) {
        const fields = recipientFieldsOf(error);
        if (fields.length > 0) {
          setFailure({ kind: "invalid", fields });
          return;
        }
      }
      setFailure(isApiError(error) && error.code === API_ERROR_CODES.network ? { kind: "network" } : { kind: "unknown", error });
    },
  });

  // With cacheComponents the route stays mounted (hidden) after leaving it; forget the finished
  // submit when the page is hidden, so coming back from step 3 shows "Tiếp tục" again.
  const { reset } = mutation;
  useEffect(() => () => {
    reset();
    setFailure(null);
  }, [reset]);

  return {
    submit: (input: ContinueInput) => {
      if (mutation.isPending || mutation.isSuccess) return;
      setFailure(null);
      mutation.mutate(input);
    },
    // Stays true after success until step 3 replaces this page.
    isSubmitting: mutation.isPending || mutation.isSuccess,
    failure,
    dismissFailure: () => setFailure(null),
  };
}
