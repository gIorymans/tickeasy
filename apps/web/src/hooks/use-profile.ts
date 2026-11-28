"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { QUERY_KEYS } from "@/hooks/query-keys";
import { clearDocumentPreviews } from "@/lib/organizer/document-previews";
import { clearOfflineWallet } from "@/lib/tickets/offline-wallet";
import {
    deleteCurrentAccount,
    fetchDeletionEligibility,
    fetchProfile,
    saveAvatar,
    savePassword,
    saveProfile,
} from "@/services/profile-service";
import { toAccount } from "@/services/session-service";
import type { ProfileDto, ProfileInput } from "@/types/profile";

export const PROFILE_QUERY_KEY = ["profile"] as const;

/** Owns profile requests and keeps header/session data in sync after every verified change. */
export function useProfile(enabled: boolean) {
    const client = useQueryClient();
    const [deleted, setDeleted] = useState(false);
    const sync = (profile: ProfileDto) => {
        client.setQueryData(PROFILE_QUERY_KEY, profile);
        client.setQueryData(QUERY_KEYS.session, toAccount(profile.account));
    };
    const profile = useQuery({
        queryKey: PROFILE_QUERY_KEY,
        queryFn: fetchProfile,
        enabled: enabled && !deleted,
        retry: false,
    });
    const save = useMutation({
        mutationFn: (input: ProfileInput) => saveProfile(input),
        onSuccess: sync,
    });
    const avatar = useMutation({
        mutationFn: (file: File | null) => saveAvatar(file),
        onSuccess: sync,
    });
    const password = useMutation({
        mutationFn: (input: { currentPassword: string; newPassword: string }) =>
            savePassword(input.currentPassword, input.newPassword),
        onSuccess: sync,
    });
    const remove = useMutation({
        mutationFn: deleteCurrentAccount,
        onSuccess: async () => {
            setDeleted(true);
            client.setQueryData(QUERY_KEYS.session, null);
            client.removeQueries({
                predicate: (query) => query.queryKey[0] !== QUERY_KEYS.session[0],
            });
            await Promise.all([clearOfflineWallet(), clearDocumentPreviews()]);
        },
    });
    return {
        profile,
        save,
        avatar,
        password,
        remove,
        deleted,
    };
}

export type ProfileController = ReturnType<typeof useProfile>;

/**
 * Asks the gateway which obligations still block deletion (rule 2.3). Run on demand, never derived
 * from the tickets or orders cached on this device.
 */
export function useDeletionEligibility() {
    return useQuery({
        queryKey: [...PROFILE_QUERY_KEY, "deletion-eligibility"],
        queryFn: fetchDeletionEligibility,
        enabled: false,
        retry: false,
        gcTime: 0,
    });
}
