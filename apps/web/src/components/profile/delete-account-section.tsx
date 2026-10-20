"use client";

import { useMutation } from "@tanstack/react-query";
import { ProfileButton as Button } from "./profile-button";
import type { ProfileController } from "@/hooks/use-profile";
import { profileErrorMessage } from "@/lib/profile-errors";
import { fetchDeletionEligibility } from "@/services/profile-service";
import type { ProfileCopy } from "./profile-copy";
import { ProfileFeedback } from "./profile-section";

/** Shows server-side blockers before requesting a fresh email code for account anonymization. */
export function DeleteAccountSection({
    controller,
    copy,
}: {
    controller: ProfileController;
    copy: ProfileCopy;
}) {
    const eligibility = useMutation({ mutationFn: fetchDeletionEligibility });
    const data = eligibility.data;
    const blocked = Boolean(
        data &&
        (data.upcoming_valid_tickets ||
            data.pending_refunds ||
            data.is_organization_representative),
    );
    const { send } = controller;
    return (
        <div className="space-y-lg">
            <p className="text-body-md text-ink-muted">
                {copy.deletionConsequence}
            </p>
            <Button
                variant="secondary"
                disabled={eligibility.isPending || send.isPending}
                onClick={() => {
                    send.reset();
                    eligibility.mutate();
                }}
            >
                {eligibility.isPending ? copy.checking : copy.checkDeletion}
            </Button>
            <ProfileFeedback
                error={eligibility.error ? copy.checkDeletionError : null}
            />
            {data && (
                <div className="space-y-md bg-neutral p-lg" aria-live="polite">
                    <h3 className="text-label-lg">
                        {blocked ? copy.blockersTitle : copy.eligible}
                    </h3>
                    {blocked && (
                        <ul className="list-disc space-y-sm pl-xl text-body-sm text-ink-muted">
                            {data.upcoming_valid_tickets > 0 && (
                                <li>
                                    {copy.ticketsBlock} (
                                    {data.upcoming_valid_tickets})
                                </li>
                            )}
                            {data.pending_refunds > 0 && (
                                <li>
                                    {copy.refundsBlock} ({data.pending_refunds})
                                </li>
                            )}
                            {data.is_organization_representative && (
                                <li>{copy.representativeBlock}</li>
                            )}
                        </ul>
                    )}
                    {!blocked && (
                        <>
                            <ProfileFeedback
                                error={
                                    send.error &&
                                    send.variables?.purpose === "DELETE_ACCOUNT"
                                        ? profileErrorMessage(send.error, copy)
                                        : null
                                }
                            />
                            <Button
                                variant="secondary"
                                className="w-full whitespace-normal sm:w-auto"
                                disabled={send.isPending}
                                onClick={() =>
                                    send.mutate({
                                        purpose: "DELETE_ACCOUNT",
                                        target: "",
                                    })
                                }
                            >
                                {send.isPending
                                    ? copy.sending
                                    : copy.sendDeletion}
                            </Button>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}
