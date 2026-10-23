"use client";

import { Button } from "@/components/ui/button";
import { SkeletonBlock } from "../ui/skeleton-block";
import { useAttendeesCopy } from "./attendees-copy";

/** Loading placeholders stay static; errors preserve the visible selection for retry. */
export function AttendeesState({
    loading,
    retry,
    retrying,
}: {
    loading: boolean;
    retry: () => void;
    retrying: boolean;
}) {
    const t = useAttendeesCopy();
    if (loading)
        return (
            <div
                role="status"
                className="flex flex-col gap-lg bg-surface p-lg md:p-xl"
            >
                <p className="text-body-sm text-ink-muted">{t.loading}</p>
                <SkeletonBlock className="h-tap-min" />
                <SkeletonBlock className="h-table-row" />
                <SkeletonBlock className="h-table-row" />
                <SkeletonBlock className="h-table-row" />
            </div>
        );
    return (
        <div
            role="alert"
            className="flex flex-col items-start gap-lg bg-surface p-lg md:p-xl"
        >
            <p className="text-body-sm">{t.loadError}</p>
            <Button
                variant="secondary"
                size="compact"
                disabled={retrying}
                onClick={retry}
            >
                {t.retry}
            </Button>
        </div>
    );
}
